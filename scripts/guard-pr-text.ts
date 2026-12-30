/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a `gh pr create`, `edit` or `comment` that gives a text,
 * so it goes through `pnpm gh-pr`, which sees to the images it shows: gh publishes the path of one on this machine, the
 * user's name in it, in place of the image.
 */
import { commandFromStdin, pullRequestCommandsIn, valuesOf } from './pull-request-commands.ts'

const publishingActions = new Set(['create', 'new', 'edit', 'comment'])

/** Whether the shell command gives a pull request a text without `pnpm gh-pr`. */
export const isBypassingGhPr = (command: string): boolean =>
  pullRequestCommandsIn(command).some(
    published =>
      !published.isThroughGhPr &&
      publishingActions.has(published.action) &&
      valuesOf(published, '--body', '-b', '--body-file', '-F').length > 0
  )

if (import.meta.main && isBypassingGhPr(commandFromStdin())) {
  console.error(
    'Write the text to a file and run `pnpm gh-pr` in place of `gh pr`, with --body-file and the full path of the file: it attaches the images on this machine the text shows.'
  )
  process.exit(2)
}
