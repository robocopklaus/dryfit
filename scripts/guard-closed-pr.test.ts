import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pullRequestsChangedBy } from './guard-closed-pr.ts'

test('a command that edits or readies a pull request names it by number or URL, or the branch’s by none', () => {
  assert.deepEqual(pullRequestsChangedBy('gh pr edit 205 --title "docs: x"'), ['205'])
  assert.deepEqual(pullRequestsChangedBy('gh pr ready https://github.com/o/r/pull/206'), [
    'https://github.com/o/r/pull/206'
  ])
  assert.deepEqual(pullRequestsChangedBy('gh pr edit --add-label bug'), [''])
})

test('every edit in a chained command counts, even after a step that failed', () => {
  assert.deepEqual(pullRequestsChangedBy('git push | grep -v remote; gh pr edit 205 --body-file b.md && gh pr ready'), [
    '205',
    ''
  ])
})

test('a command that only reads or creates a pull request changes none', () => {
  assert.deepEqual(pullRequestsChangedBy('gh pr view 205 --json state && gh pr create --draft --title "x"'), [])
})
