/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a Bash command that edits or readies a pull request
 * that is merged or closed, as the pre-push hook in `package.json` blocks a push to one. A step chained after one that
 * failed still runs, so the command is checked before it runs, not its outcome.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

/**
 * The pull request each `gh pr edit` or `gh pr ready` in the command changes: the number or URL right after it, or ''
 * for the current branch's when none follows.
 */
export const pullRequestsChangedBy = (command: string): string[] =>
  [...command.matchAll(/\bgh\s+pr\s+(?:edit|ready)\b(?:\s+(\d+|https:\/\/\S+\/pull\/\d+)(?=\s|$))?/g)].map(
    ([, pullRequest = '']) => pullRequest
  )

const hookInput = z.looseObject({ tool_input: z.looseObject({ command: z.string() }) })

/** The state of the pull request, such as OPEN or MERGED, or undefined where gh finds none, as on a branch without one. */
const stateOf = (pullRequest: string): string | undefined => {
  const selector = pullRequest ? [pullRequest] : []
  try {
    return execFileSync('gh', ['pr', 'view', ...selector, '--json', 'state', '--jq', '.state'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return undefined
  }
}

if (import.meta.main) {
  const { data } = hookInput.safeParse(JSON.parse(readFileSync(0, 'utf8')))
  for (const pullRequest of pullRequestsChangedBy(data?.tool_input.command ?? '')) {
    const state = stateOf(pullRequest)
    if (state !== undefined && state !== 'OPEN') {
      console.error(
        `Pull request ${pullRequest || 'of this branch'} is ${state}: open a new one from a branch off main.`
      )
      process.exit(2)
    }
  }
}
