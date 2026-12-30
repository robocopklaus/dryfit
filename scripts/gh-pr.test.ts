/**
 * Pins what `pnpm gh-pr` hands gh, by a gh of the test's own on the PATH that prints its arguments and knows one pull
 * request, 348 from the branch `docs/identity`.
 */
import assert from 'node:assert/strict'
import { execFileSync, type SpawnSyncReturns, spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { test } from 'node:test'
import { newDirectory } from './new-directory.ts'

const directory = newDirectory()
writeFileSync(
  join(directory, 'gh'),
  `#!/bin/sh
case "$*" in
  'pr view 348 --json headRefName --jq .headRefName') echo docs/identity ;;
  'pr view '*) exit 1 ;;
  *) printf '%s\\n' "$@"; exit 3 ;;
esac
`,
  { mode: 0o755 }
)

/** A repository with the branch `docs/identity` checked out. */
const repository = newDirectory()
execFileSync('git', ['init', '--quiet', '--initial-branch', 'docs/identity', repository])

const ghPr = (...args: string[]): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [resolve('scripts/gh-pr.ts'), ...args], {
    cwd: repository,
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
  for (const flag of [['-F', bodyFile], [`-F${bodyFile}`], ['-dF', bodyFile], [`--body-file=${bodyFile}`]])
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

test('refuses an image linked on the branch of the pull request, as merging deletes the branch', () => {
  for (const url of [
    'https://github.com/o/r/blob/docs/identity/docs/a.png?raw=true',
    'https://github.com/o/r/raw/refs/heads/docs/identity/a.png',
    'https://raw.githubusercontent.com/o/r/docs/identity/a.png'
  ])
    for (const command of [
      ['create'],
      ['create', '--head', 'docs/identity'],
      ['create', '-H', 'fork:docs/identity'],
      ['edit', '348'],
      ['comment', '--edit-last', '348']
    ]) {
      const { status, stdout, stderr } = ghPr(...command, '--body-file', bodyFileWith(`![a](${url})`))
      assert.deepEqual([status, stdout], [1, ''], command.join(' '))
      assert.ok(
        stderr.includes(
          `Error: Merging deletes the branch docs/identity and with it the image ${url}: show the file on this machine in its place.`
        ),
        stderr
      )
    }
})

/** A body file that shows an image linked on the branch. */
const onBranch = (branch: string): string => bodyFileWith(`![a](https://github.com/o/r/blob/${branch}/a.png)`)

test('lets pass an image linked on a branch that stays, such as main or a prototype', () => {
  for (const branch of ['main', 'prototype/identity', 'docs/identity-boards'])
    assert.equal(ghPr('edit', '348', '-F', onBranch(branch)).status, 3, branch)
  assert.equal(ghPr('create', '--head', 'docs/other', '-F', onBranch('docs/identity')).status, 3)
  // Where gh finds no pull request.
  assert.equal(ghPr('edit', '7', '-F', onBranch('docs/identity')).status, 3)
})
