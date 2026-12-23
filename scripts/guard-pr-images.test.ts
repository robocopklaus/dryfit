import assert from 'node:assert/strict'
import { test } from 'node:test'
import { objectionTo } from './guard-pr-images.ts'

const files = new Map([
  ['/tmp/plain.md', "The Study's Plan, ![before](https://github.com/user-attachments/assets/1)"],
  ['/tmp/images.md', '| ![wide](/tmp/a.png) | ![narrow](/tmp/b.png) |']
])

const objection = (command: string): string | undefined =>
  objectionTo(command, path => {
    const text = files.get(path)
    if (text === undefined) throw new Error(`ENOENT: ${path}`)
    return text
  })

const missing = (...paths: string[]): string =>
  `The body shows images the command does not attach. Add, each path written out: ${paths.map(path => `--attach ${path}`).join(' ')}`

test('a body whose images are all attached or already uploaded may be published', () => {
  assert.equal(objection('gh pr create --title "feat: x" --body-file /tmp/plain.md'), undefined)
  assert.equal(
    objection('gh pr edit 348 --body-file "/tmp/images.md" --attach /tmp/a.png --attach=/tmp/b.png'),
    undefined
  )
  assert.equal(objection("gh pr edit -F /tmp/images.md --attach '/tmp/a.png#Wide' --attach /tmp/b.png"), undefined)
  assert.equal(objection('gh pr comment 348 --body "![a](/tmp/a.png)" --attach /tmp/a.png'), undefined)
})

test('a body with an image that is not attached is named with the flags that attach it', () => {
  assert.equal(objection('gh pr create --body-file /tmp/images.md --attach /tmp/a.png'), missing('/tmp/b.png'))
  assert.equal(objection('gh pr comment 348 --body "![a](/tmp/a.png)"'), missing('/tmp/a.png'))
})

test('attachments in a variable count as missing, as the hook cannot tell what it holds', () => {
  assert.equal(objection('gh pr edit 348 --body-file /tmp/images.md $IMAGES'), missing('/tmp/a.png', '/tmp/b.png'))
})

test('a body in a heredoc is read too, whatever apostrophes it holds', () => {
  const command = "gh pr create --body-file - <<EOF\nThe Study's Plan: ![a](/tmp/a.png)\nEOF"

  assert.equal(objection(command), missing('/tmp/a.png'))
  assert.equal(objection(command.replace('-file -', '-file - --attach /tmp/a.png')), undefined)
})

test('a body file the hook cannot read, such as one behind a variable, is refused', () => {
  assert.equal(
    objection('gh pr create --body-file $T/pr.md'),
    'Cannot read the body file $T/pr.md: write it in a command before this one, and give its full path without a variable.'
  )
})

test('a command that publishes no pull request text is left alone', () => {
  assert.equal(objection('gh pr view 348 --json body'), undefined)
  assert.equal(objection('cat > /tmp/x.md <<EOF\n![a](/tmp/a.png)\nEOF'), undefined)
})
