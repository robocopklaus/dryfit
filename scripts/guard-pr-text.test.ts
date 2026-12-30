import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isBypassingGhPr } from './guard-pr-text.ts'

test('a `gh pr` command that gives a pull request its text is refused, however it gives it', () => {
  for (const command of [
    'gh pr create --title "feat: x" --body-file /tmp/pr.md',
    'gh -R o/r pr new \\\n  --draft -F /tmp/pr.md',
    'gh pr edit 348 --body=x',
    'git push; gh pr comment 348 -b "looks good"',
    `gh pr create --body "$(cat <<'EOF'\nThe Study's Plan\nEOF\n)"`,
    'pnpm gh-pr edit 1 --body-file /tmp/pr.md && gh pr comment 2 --body x',
    'U=$(gh pr create --title x --body-file /tmp/pr.md); echo $U',
    'gh pr comment $(gh pr view --json number --jq .number) --body x',
    'gh pr create -dF /tmp/pr.md',
    'gh pr comment 348 -b"looks good"',
    // An odd number of escaped quotes before the text.
    String.raw`gh pr create --title 'fix: don'\''t crash' --body-file /tmp/pr.md`,
    String.raw`gh pr create --title "fix: a 5\" gap" --body-file /tmp/pr.md`,
    String.raw`echo it\'s done; gh pr edit 348 --body x`
  ])
    assert.equal(isBypassingGhPr(command), true, command)
})

test('a command that runs `pnpm gh-pr`, or gives no pull request a text, is left alone', () => {
  for (const command of [
    'pnpm gh-pr create --title x --body-file "$DIR/pr.md"',
    'pnpm --silent run gh-pr edit 5 -F /tmp/pr.md',
    'node scripts/gh-pr.ts comment 5 -F /tmp/pr.md',
    'gh pr edit 3 --title "docs: x" --add-label bug',
    'git commit -F message.txt && gh pr create --fill',
    'gh pr view 348 --json body | grep -F github.com',
    'gh pr create --help | grep body',
    'gh issue create --body x',
    'git commit -m "gh pr create --body x"',
    'cat > /tmp/x.md <<EOF\ngh pr create --body x\nEOF'
  ])
    assert.equal(isBypassingGhPr(command), false, command)
})
