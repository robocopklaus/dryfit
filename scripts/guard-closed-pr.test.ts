import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pullRequestsChangedBy } from './guard-closed-pr.ts'

test('a command that edits or readies a pull request selects it by number, URL or branch, or the branch’s by none', () => {
  assert.deepEqual(pullRequestsChangedBy('gh pr edit 205 --title "docs: x"'), [['205']])
  assert.deepEqual(pullRequestsChangedBy('gh pr ready https://github.com/o/r/pull/206'), [
    ['https://github.com/o/r/pull/206']
  ])
  assert.deepEqual(pullRequestsChangedBy('gh pr edit "#205" --add-label bug'), [['205']])
  assert.deepEqual(pullRequestsChangedBy('gh pr edit door-two-leaves --add-label bug'), [['door-two-leaves']])
  assert.deepEqual(pullRequestsChangedBy('gh pr edit --add-label bug'), [[]])
  for (const run of ['pnpm gh-pr', 'pnpm -s gh-pr', 'pnpm run gh-pr', 'node scripts/gh-pr.ts'])
    assert.deepEqual(pullRequestsChangedBy(`${run} edit 205 --body-file x.md`), [['205']], run)
})

test('the pull request may follow flags, and a repository given to gh selects it too', () => {
  assert.deepEqual(pullRequestsChangedBy('gh pr edit --title "Release 12" --remove-milestone 205'), [['205']])
  assert.deepEqual(pullRequestsChangedBy('gh -R o/r pr edit 205 --title x'), [['205', '--repo', 'o/r']])
  assert.deepEqual(pullRequestsChangedBy('gh pr ready --repo=o/r 205'), [['205', '--repo', 'o/r']])
})

test('every edit in a chained command counts, even after a step that failed', () => {
  assert.deepEqual(pullRequestsChangedBy('git push | grep -v remote; gh pr edit 205; echo hi'), [['205']])
  assert.deepEqual(pullRequestsChangedBy('gh pr edit 205&& gh pr ready\ngh pr edit 7|cat'), [['205'], [], ['7']])
})

test('a separator inside quotes, such as in a body, does not split the command', () => {
  const body = `gh pr edit 205 --body "$(cat <<'EOF'\nA; b && c | d\nEOF\n)"`

  assert.deepEqual(pullRequestsChangedBy(body), [['205']])
})

test('a command that names a help flag counts, but where the flag asks for the help of the command itself', () => {
  for (const command of [
    String.raw`gh pr edit 3 --title "docs: explain \"gh pr create --help first\""`,
    String.raw`gh pr edit 3 --title 'fix: don'\''t pass -h twice'`,
    'gh pr edit 3 --add-label bug # see gh pr edit --help'
  ])
    assert.deepEqual(pullRequestsChangedBy(command), [['3']], command)
  assert.deepEqual(pullRequestsChangedBy('gh pr edit --help; gh pr ready -h'), [])
})

test('a command that only reads, creates or mentions a pull request changes none', () => {
  assert.deepEqual(pullRequestsChangedBy('gh pr view 205 --json state && gh pr create --draft --title "x"'), [])
  assert.deepEqual(pullRequestsChangedBy('git commit -m "gh pr edit 205; gh pr ready"'), [])
})
