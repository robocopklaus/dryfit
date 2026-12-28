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

const bodyFile = join(directory, 'body.md')
writeFileSync(
  bodyFile,
  '| ![wide](/tmp/a.png) | ![narrow](</tmp/b c.png>) |\n![wide](/tmp/a.png) ![old](https://example.com/x.png) `![x](y.png)`'
)

test('attaches each image on this machine the body file shows once, and ends as gh does', () => {
  const { status, stdout } = ghPr('create', '--draft', '--title', 'feat: x y', '--body-file', bodyFile)
  assert.equal(
    stdout,
    ['pr', 'create', '--draft', '--title', 'feat: x y', '--body-file', bodyFile]
      .concat(['--attach', '/tmp/a.png', '--attach', '/tmp/b c.png', ''])
      .join('\n')
  )
  assert.equal(status, 3)
})

test('finds the body file however its flag is written, also behind the pull request’s number', () => {
  for (const flag of [['-F', bodyFile], [`--body-file=${bodyFile}`]])
    assert.match(ghPr('edit', '348', ...flag).stdout, /\n--attach\n\/tmp\/a\.png\n--attach\n\/tmp\/b c\.png\n$/)
})

test('without a body file it fails, as it reads the images from one', () => {
  const { status, stdout, stderr } = ghPr('comment', '348', '--body', '![a](/tmp/a.png)')
  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /Error: `pnpm gh-pr` reads the images to attach from a --body-file\./)
})
