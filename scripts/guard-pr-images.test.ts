import assert from 'node:assert/strict'
import { test } from 'node:test'
import { objectionTo } from './guard-pr-images.ts'

const files = new Map([
  [
    '/tmp/plain.md',
    "The Study's Plan, ![before](https://github.com/user-attachments/assets/1), as `![x](y.png)`\n\n```\n![x](y.png)\n```"
  ],
  ['/tmp/images.md', '| ![wide](/tmp/a.png) | ![edge [1] "x"](/tmp/b.png "Narrow") |']
])

/** The refusal of the command on a pull request whose branch is the one given. */
const objection = (command: string, branch?: string): string | undefined =>
  objectionTo(
    command,
    path => {
      const text = files.get(path)
      if (text === undefined) throw new Error(`ENOENT: ${path}`)
      return text
    },
    () => branch,
    { JOB_DIR: '/tmp' }
  )

const showing = (branch: string): string => `gh pr create --body "![a](https://github.com/o/r/blob/${branch}/a.png)"`

const missing = (...paths: string[]): string =>
  `The text shows images the command does not attach. Run \`pnpm gh-pr\` in place of \`gh pr\`, which attaches those of its --body-file, or add, each path written out: ${paths.map(path => `--attach '${path}'`).join(' ')}`

const refusal = (path: string): string => `Cannot read the body file ${path}: give its full path, without a variable.`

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

test('`pnpm gh-pr` attaches the images itself, but is refused what gh is besides', () => {
  for (const run of ['pnpm gh-pr', 'pnpm --silent run gh-pr', 'node scripts/gh-pr.ts'])
    assert.equal(objection(`${run} create --title x --body-file /tmp/images.md`), undefined, run)
  assert.equal(objection('pnpm gh-pr edit 5 --body-file $DIR/pr.md'), refusal('$DIR/pr.md'))
  assert.match(
    objection(showing('docs/identity').replace('gh pr', 'pnpm gh-pr'), 'docs/identity') ?? '',
    /^Merging deletes the branch docs\/identity /
  )
})

test('an image linked on the branch of the pull request is refused, as merging deletes the branch', () => {
  for (const url of [
    'https://github.com/o/r/blob/docs/identity/docs/a.png?raw=true',
    'https://github.com/o/r/raw/refs/heads/docs/identity/a.png',
    'https://raw.githubusercontent.com/o/r/docs/identity/a.png'
  ])
    for (const command of ['create', 'edit 5', 'comment 5'])
      assert.equal(
        objection(`gh pr ${command} --body "![a](${url})"`, 'docs/identity'),
        `Merging deletes the branch docs/identity and with it the image ${url}: show the file on this machine in its place.`
      )
})

test('an image linked on a branch that stays, such as main or a prototype, may be published', () => {
  for (const branch of ['prototype/identity', 'docs/identity-boards', 'main'])
    assert.equal(objection(showing(branch), 'docs/identity'), undefined, branch)
  // As in `git switch --create docs/x && gh pr create`, checked while main is checked out.
  assert.equal(objection(showing('main'), 'main'), undefined)
  // Where gh finds no pull request.
  assert.equal(objection(showing('docs/identity')), undefined)
})

test('the branch of the pull request is asked for only when its text shows an image on GitHub', () => {
  assert.equal(
    objectionTo(
      'gh pr comment 5 --body "![a](https://example.com/a.png)"',
      () => '',
      () => assert.fail('asked for the branch'),
      {}
    ),
    undefined
  )
})

test('attachments in a variable count as missing, as they are not written as in the text', () => {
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

test('a body file the command writes behind a variable is read from its heredoc, though named by its full path', () => {
  const command = 'cat > "$DIR/pr.md" <<E\n![a](/tmp/a.png)\nE\ngh pr create --body-file /tmp/dir/pr.md'

  assert.equal(objection(command), missing('/tmp/a.png'))
  assert.equal(objection(`${command} --attach /tmp/a.png`), undefined)
})

test('a body file behind a variable of the environment, or one the command sets first, is read', () => {
  for (const command of [
    'gh pr create --body-file $JOB_DIR/images.md',
    `gh pr create --body-file "\${JOB_DIR}/images.md"`,
    'T=/tmp; gh pr create --body-file $T/images.md',
    'T="$JOB_DIR" && gh pr create --body-file "$T/images.md"'
  ])
    assert.equal(objection(command), missing('/tmp/a.png', '/tmp/b.png'), command)
})

test('a body file behind a variable is refused where it may be another file than the shell gives gh', () => {
  for (const command of [
    // Which value holds takes running the command.
    'T=/tmp; gh pr create --body-file $T/plain.md; T=/other',
    'T=/other; T=/tmp; gh pr create --body-file $T/plain.md',
    "T=/tmp; gh pr create --body-file $T/plain.md; echo 'T=/other'",
    'gh pr create --body-file $T/plain.md; T=/tmp',
    // The shell reads the variable before it sets it for gh.
    'T=/tmp gh pr create --body-file $T/plain.md',
    'JOB_DIR=; gh pr create --body-file $JOB_DIR/plain.md',
    'T="/tmp /x"; gh pr create --body-file "$T/plain.md"',
    // The file is written anew before gh reads it.
    'T=/tmp; ls > /tmp/plain.md; gh pr create --body-file $T/plain.md',
    `T=/tmp; ls > \${T}/plain.md; gh pr create --body-file $T/plain.md`
  ])
    assert.match(objection(command) ?? '', /^Cannot read the body file /, command)
})

test('a body file the command writes under another spelling of its path is read from its heredoc alone', () => {
  const command = `T=/tmp; cat > "\${T}/images.md" <<E\nno image\nE\ngh pr create --body-file $T/images.md`

  assert.equal(objection(command), undefined)
})

test('a body file the hook cannot read, such as one behind a variable set nowhere, is refused', () => {
  assert.equal(objection('gh pr create --body-file $DIR/pr.md'), refusal('$DIR/pr.md'))
  assert.equal(objection('ls > $DIR/list.md; gh pr create --body-file /tmp/dir/pr.md'), refusal('/tmp/dir/pr.md'))
  // Written by another program than a heredoc, its text goes unread.
  assert.equal(
    objection('echo "![a](/tmp/a.png)" > "$DIR/pr.md"\ngh pr create --body-file /tmp/dir/pr.md'),
    refusal('/tmp/dir/pr.md')
  )
  assert.equal(objection('ls > /tmp/pr.md; gh pr create --body-file /tmp/dir/pr.md'), refusal('/tmp/dir/pr.md'))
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
