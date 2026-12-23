/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a Bash command that edits or readies a pull request
 * that is merged or closed, as the pre-push hook in `package.json` blocks a push to a merged one. A step chained after
 * one that failed still runs, so the command is checked before it runs, not its outcome.
 */
import { execFileSync } from 'node:child_process'
import { z } from 'zod'
import { commandFromStdin, pullRequestCommandsIn } from './pull-request-commands.ts'

/**
 * The arguments of `gh pr view` that select the pull request each `gh pr edit` or `gh pr ready` in the command changes:
 * its number, URL or branch, and the repository gh is given, or none for the current branch's.
 */
export const pullRequestsChangedBy = (command: string): string[][] =>
  pullRequestCommandsIn(command)
    .filter(({ action }) => action === 'edit' || action === 'ready')
    .map(({ selector, flags }) => {
      const repo = flags.findLast(({ name }) => name === '-R' || name === '--repo')?.value
      return [...(selector ? [selector.replace(/^#/, '')] : []), ...(repo ? ['--repo', repo] : [])]
    })

const pullRequestStateSchema = z.enum(['OPEN', 'CLOSED', 'MERGED'])

/**
 * The state of the pull request the arguments select, or undefined where gh finds none, as on a branch without one,
 * or fails, as without a network, where `gh pr edit` fails too.
 */
const stateOf = (selector: string[]): string | undefined => {
  try {
    const output = execFileSync('gh', ['pr', 'view', ...selector, '--json', 'state', '--jq', '.state'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    })
    return pullRequestStateSchema.safeParse(output.trim()).data
  } catch {
    return undefined
  }
}

if (import.meta.main) {
  for (const selector of pullRequestsChangedBy(commandFromStdin())) {
    const state = stateOf(selector)
    if (state !== undefined && state !== 'OPEN') {
      const name = selector.length > 0 ? selector.join(' ') : 'of this branch'
      console.error(`Pull request ${name} is ${state}: open a new one from a branch off main.`)
      process.exit(2)
    }
  }
}
