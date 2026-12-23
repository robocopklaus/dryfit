/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a Bash command that edits or readies a pull request
 * that is merged or closed, as the pre-push hook in `package.json` blocks a push to a merged one. A step chained after
 * one that failed still runs, so the command is checked before it runs, not its outcome.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

/**
 * The words of each simple command in the shell command: split at `;`, `&`, `|` and line breaks outside quotes, with
 * the quotes removed. Escapes and nested quotes are not read, so a word may come out wrong, never a command too many.
 */
const simpleCommandsOf = (command: string): string[][] => {
  const commands: string[][] = []
  let words: string[] = []
  let word: string | undefined
  let quote: string | undefined
  const endWord = (): void => {
    if (word !== undefined) words.push(word)
    word = undefined
  }
  const endCommand = (): void => {
    endWord()
    if (words.length > 0) commands.push(words)
    words = []
  }
  for (const char of command) {
    if (quote !== undefined) {
      if (char === quote) quote = undefined
      else word += char
    } else if (char === '"' || char === "'") {
      quote = char
      word ??= ''
    } else if (';&|\n'.includes(char)) endCommand()
    else if (/\s/.test(char)) endWord()
    else word = (word ?? '') + char
  }
  endCommand()
  return commands
}

/** The flags of gh and of `gh pr edit` or `gh pr ready` that take no value. */
const flagsWithoutValue = new Set(['--remove-milestone', '--undo', '--help', '-h'])

/**
 * The arguments of `gh pr view` that select the pull request each `gh pr edit` or `gh pr ready` in the command changes:
 * its number, URL or branch, and the repository gh is given, or none for the current branch's.
 */
export const pullRequestsChangedBy = (command: string): string[][] =>
  simpleCommandsOf(command).flatMap(words => {
    // Variables set for the command come before it.
    const [program, ...args] = words.slice(words.findIndex(word => !/^\w+=/.test(word)))
    if (program !== 'gh') return []
    let repo: string | undefined
    const positionals: string[] = []
    for (let i = 0; i < args.length; i++) {
      const arg = args[i] ?? ''
      if (!arg.startsWith('-')) positionals.push(arg)
      else if (arg.startsWith('--repo=')) repo = arg.slice('--repo='.length)
      else if (arg.includes('=') || flagsWithoutValue.has(arg)) continue
      else if (arg === '-R' || arg === '--repo') repo = args[++i]
      else i++
    }
    const [group, action, selector] = positionals
    if (group !== 'pr' || (action !== 'edit' && action !== 'ready')) return []
    return [[...(selector ? [selector.replace(/^#/, '')] : []), ...(repo ? ['--repo', repo] : [])]]
  })

const hookInputSchema = z.looseObject({ tool_input: z.looseObject({ command: z.string() }) })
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

/** The Bash command Claude Code is about to run, as it hands it to a PreToolUse hook on stdin. */
export const commandFromStdin = (): string =>
  hookInputSchema.safeParse(JSON.parse(readFileSync(0, 'utf8'))).data?.tool_input.command ?? ''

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
