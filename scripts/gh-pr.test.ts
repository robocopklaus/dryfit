/** Pins what `pnpm gh-pr` hands gh, by a gh of the test's own on the PATH that prints its arguments. */
import assert from 'node:assert/strict'
import { type SpawnSyncReturns, spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { newDirectory } from './new-directory.ts'

const directory = newDirectory()
writeFileSync(join(directory, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$@"\nexit 3\n', { mode: 0o755 })

const ghPr = (...args: string[]): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, ['scripts/gh-pr.ts', ...args], {
    encoding: 'utf8',
    // oxlint-disable-next-line node/no-process-env -- the script finds gh on the PATH
    env: { ...process.env, PATH: `${directory}${delimiter}${process.env.PATH}` }
  })

const bodyFileWith = (text: string): string => {
  const file = join(newDirectory(), 'body.md')
  writeFileSync(file, text)
  return file
}

const bodyFile = bodyFileWith(
  '| ![wide](/tmp/a.png) | ![narrow](</tmp/b c.png>) |\n![wide](/tmp/./a.png) ![old](https://example.com/x.png)\n' +
    '`![x](y.png)`\n```md\n![x](y.png)\n```'
)

test('attaches each image on this machine the body file shows once, those in code aside, and ends as gh does', () => {
  const args = ['create', '--draft', '--title', 'feat: x y', '--body-file', bodyFile]
  const { status, stdout } = ghPr(...args)
  assert.equal(stdout, ['pr', ...args, '--attach', '/tmp/a.png', '--attach', '/tmp/b c.png', ''].join('\n'))
  assert.equal(status, 3)
})

test('finds the body file however its flag is written, also behind the pull request’s number', () => {
  for (const flag of [['-F', bodyFile], [`--body-file=${bodyFile}`]])
    assert.match(ghPr('edit', '348', ...flag).stdout, /\n--attach\n\/tmp\/a\.png\n--attach\n\/tmp\/b c\.png\n$/)
})

test('leaves out an image the command attaches itself, as gh refuses a file attached twice', () => {
  const args = ['edit', '348', '--attach', '/tmp/a.png#Wide', '-F', bodyFile]
  assert.equal(ghPr(...args).stdout, ['pr', ...args, '--attach', '/tmp/b c.png', ''].join('\n'))
})

test('runs nothing without the full path of a body file, or where that shows an image by a relative one', () => {
  for (const [flags, message] of [
    [['--body', '![a](/tmp/a.png)'], 'Give the full path of the body as --body-file.'],
    [['--body-file', '-'], 'Give the full path of the body as --body-file.'],
    [['--body-file', 'README.md'], 'Give the full path of the body as --body-file.'],
    // gh would find nothing left to read there.
    [['--body-file', '/dev/stdin'], 'Give the full path of the body as --body-file.'],
    [['--body-file', bodyFileWith('![a](a.png)')], 'Give the full path of the image a.png.']
  ] as const) {
    const { status, stdout, stderr } = ghPr('comment', '348', ...flags)
    assert.deepEqual([status, stdout], [1, ''], flags.join(' '))
    assert.ok(stderr.includes(`Error: ${message}`), stderr)
  }
})
