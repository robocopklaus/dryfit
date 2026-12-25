/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a Bash command that edits or readies a pull request
 * that is merged or closed, as the pre-push hook in `package.json` blocks a push to a merged one. A step chained after
 * one that failed still runs, so the command is checked before it runs, not its outcome.
 */
import { z } from 'zod'
import { commandFromStdin, pullRequestCommandsIn, pullRequestField, selectorOf } from './pull-request-commands.ts'

/** What selects the pull request each `gh pr edit` or `gh pr ready` in the command changes. */
export const pullRequestsChangedBy = (command: string): string[][] =>
  pullRequestCommandsIn(command)
    .filter(({ action }) => action === 'edit' || action === 'ready')
    .map(selectorOf)

const pullRequestStateSchema = z.enum(['OPEN', 'CLOSED', 'MERGED'])

if (import.meta.main) {
  for (const selector of pullRequestsChangedBy(commandFromStdin())) {
    // Undefined where gh fails, as without a network, where `gh pr edit` fails too.
    const state = pullRequestStateSchema.safeParse(pullRequestField(selector, 'state')).data
    if (state !== undefined && state !== 'OPEN') {
      const name = selector.length > 0 ? selector.join(' ') : 'of this branch'
      console.error(`Pull request ${name} is ${state}: open a new one from a branch off main.`)
      process.exit(2)
    }
  }
}
