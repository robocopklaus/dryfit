import assert from 'node:assert/strict'
import { test } from 'node:test'
import { objectionTo } from './guard-pr-images.ts'

const files = new Map([
  ['/tmp/plain.md', "The Study's Plan, ![before](https://github.com/user-attachments/assets/1), as `![x](y.png)`"],
  ['/tmp/images.md', '| ![wide](/tmp/a.png) | ![edge [1] "x"](/tmp/b.png "Narrow") |']
])

const objection = (command: string, branch = 'main'): string | undefined =>
  objectionTo(
    command,
    path => {
      const text = files.get(path)
      if (text === undefined) throw new Error(`ENOENT: ${path}`)
      return text
    },
    () => branch
  )

const missing = (...paths: string[]): string =>
  `The text shows images the command does not attach. Add, each path written out: ${paths.map(path => `--attach '${path}'`).join(' ')}`

test('text whose images are all attached or already uploaded may be published', () => {
  for (const command of [
    'gh pr create --title "feat: x" --body-file /tmp/plain.md',
    'gh pr edit 348 --body-file "/tmp/images.md" --attach /tmp/a.png --attach=/tmp/b.png',
    "gh pr edit -F /tmp/images.md --attach '/tmp/a.png#Wide' --attach /tmp/b.png",
    'gh pr comment 348 --body "![a](./a.png) ![b](</tmp/b c.png>)" --attach a.png --attach "/tmp/b c.png"'
  ])
    assert.equal(objection(command), undefined, command)
})

test('an image that is not attached is named with the flag that attaches it', () => {
  assert.equal(objection('gh pr create --body-file /tmp/images.md --attach /tmp/a.png'), missing('/tmp/b.png'))
  assert.equal(objection('gh -R o/r pr new \\\n  --draft -F /tmp/images.md'), missing('/tmp/a.png', '/tmp/b.png'))
  assert.equal(objection('git push; gh pr comment 348 --body "![a](/tmp/a.png)"'), missing('/tmp/a.png'))
})

test('an image linked on the branch of the pull request is refused, as merging deletes the branch', () => {
  for (const url of [
    'https://github.com/o/r/blob/docs/identity/docs/a.png?raw=true',
    'https://github.com/o/r/raw/refs/heads/docs/identity/a.png',
    'https://raw.githubusercontent.com/o/r/docs/identity/a.png'
  ]) {
    const refusal = `Merging deletes the branch docs/identity and with it the image ${url}: show the file on this machine in its place, with --attach.`
    assert.equal(objection(`gh pr create --body "![a](${url})"`, 'docs/identity'), refusal)
    assert.equal(objection(`gh pr create --head docs/identity --body "![a](${url})"`), refusal)
  }
})

test('an image linked on a branch that stays, such as a prototype, may be published', () => {
  for (const url of [
    'https://github.com/o/r/blob/prototype/identity/a.png?raw=true',
    'https://github.com/o/r/blob/docs/identity-boards/a.png'
  ])
    assert.equal(objection(`gh pr create --body "![a](${url})"`, 'docs/identity'), undefined, url)
  // A detached HEAD has no branch.
  assert.equal(objection('gh pr create --body "![a](https://github.com/o/r/blob/main/a.png)"', ''), undefined)
})

test('attachments in a variable count as missing, as the hook cannot tell what it holds', () => {
  assert.equal(objection('gh pr edit 348 --body-file /tmp/images.md $IMAGES'), missing('/tmp/a.png', '/tmp/b.png'))
})

test('an attachment of another command in the same call does not count', () => {
  const command = 'gh pr comment 1 --body x --attach /tmp/a.png && gh pr comment 2 --body "![a](/tmp/a.png)"'

  assert.equal(objection(command), missing('/tmp/a.png'))
})

test('a heredoc that is the body or writes the body file is read, whatever apostrophes it holds', () => {
  const text = "The Study's Plan: ![a]($DIR/a.png)"
  for (const command of [
    `gh pr create --body-file - <<EOF\n${text}\nEOF`,
    `gh pr create --body "$(cat <<'EOF'\n${text}\nEOF\n)"`,
    `cat > $DIR/pr.md <<E\n${text}\nE\ngh pr create --body-file $DIR/pr.md`,
    `cat <<E >"/tmp/plain.md"\n${text}\nE\ngh pr create --body-file /tmp/plain.md`
  ]) {
    assert.equal(objection(command), missing('$DIR/a.png'), command)
    assert.equal(objection(command.replace('pr create', 'pr create --attach $DIR/a.png')), undefined, command)
  }
})

test('a body file the hook cannot read, such as one behind a variable, is refused', () => {
  assert.equal(
    objection('gh pr create --body-file $DIR/pr.md'),
    'Cannot read the body file $DIR/pr.md: give its full path, without a variable, also where this command writes it.'
  )
})

test('a command that publishes no text of a pull request is left alone', () => {
  for (const command of [
    'gh pr view 348 --json body',
    'cat > /tmp/x.md <<EOF\n![a](/tmp/a.png)\nEOF',
    'git commit -F message.txt && gh pr create --fill',
    'gh pr edit 3 -F /tmp/plain.md && gh pr view 3 | grep -F github.com',
    'git commit -m "gh pr create shows ![a](/tmp/a.png)"',
    'gh issue create --body "![a](/tmp/a.png)"',
    'cat > /tmp/x.md <<EOF\n![a](/tmp/a.png)\nEOF\ngh pr create --help | grep attach'
  ])
    assert.equal(objection(command), undefined, command)
})
