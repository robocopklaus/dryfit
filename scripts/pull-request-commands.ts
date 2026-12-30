/** What the PreToolUse hooks on pull requests (`.claude/settings.json`) and `pnpm gh-pr` read from a `gh pr` command. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

const hookInputSchema = z.looseObject({ tool_input: z.looseObject({ command: z.string() }) })

/** The Bash command Claude Code is about to run, as it hands it to a PreToolUse hook on stdin. */
export const commandFromStdin = (): string =>
  hookInputSchema.safeParse(JSON.parse(readFileSync(0, 'utf8'))).data?.tool_input.command ?? ''

/** A heredoc, with what follows its start on that line in the group `line`. */
const heredoc = /<<-?\s*(?<quote>['"]?)(?<end>\w+)\k<quote>(?<line>[^\n]*)\n(?:.*\n)*?[ \t]*\k<end>(?=\s|$)/g

/**
 * The words of each simple command in the shell command: split at `;`, `&`, `|` and line breaks outside quotes, with
 * the quotes removed. A heredoc's text is left out and an escaped line break joins two lines; nested quotes are not read,
 * so a word may come out wrong, never a command too many.
 */
const simpleCommandsOf = (command: string): string[][] => {
  const commands: string[][] = []
  let words: string[] = []
  let word: string | undefined
  let quote: string | undefined
  let isEscaped = false
  const endWord = (): void => {
    if (word !== undefined) words.push(word)
    word = undefined
  }
  const endCommand = (): void => {
    endWord()
    if (words.length > 0) commands.push(words)
    words = []
  }
  for (const char of command.replaceAll(heredoc, '$<line>').replaceAll('\\\n', ' ')) {
    if (isEscaped) {
      word = (word ?? '') + char
      isEscaped = false
    } else if (char === '\\' && quote !== "'") isEscaped = true
    else if (quote !== undefined) {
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

/** The flags of gh and of the `gh pr` commands read here that take no value. */
const flagsWithoutValue = new Set(
  (
    '--help -h --remove-milestone --undo --draft -d --fill -f --fill-first --fill-verbose --web -w --editor -e ' +
    '--dry-run --no-maintainer-edit --edit-last --create-if-none'
  ).split(' ')
)

/** A `gh pr` command: such as `edit`, the pull request it selects, if any, and its flags with their values. */
export interface PullRequestCommand {
  action: string
  selector: string | undefined
  flags: Flag[]
}

interface Flag {
  name: string
  value: string
}

/**
 * The `gh pr` command gh's arguments give, or undefined where they give another or ask for the command's help, which runs
 * nothing: with the flag right after its action, as further on it may be a word of a title that `simpleCommandsOf` splits
 * wrong.
 */
export const pullRequestCommandOf = (args: string[]): PullRequestCommand | undefined => {
  const positionals: string[] = []
  const flags: Flag[] = []
  for (let i = 0; i < args.length; i++) {
    let arg = args[i] ?? ''
    // Short flags may share a word, the last with its value, as in `-dF/tmp/pr.md`.
    while (arg.length > 2 && flagsWithoutValue.has(arg.slice(0, 2))) arg = `-${arg.slice(2)}`
    const [, name, value] = /^(--[^=]+)=(.*)$/s.exec(arg) ?? /^(-[^-])(.+)$/s.exec(arg) ?? []
    if (!arg.startsWith('-')) positionals.push(arg)
    else if (name !== undefined) flags.push({ name, value: value ?? '' })
    else if (!flagsWithoutValue.has(arg)) flags.push({ name: arg, value: args[++i] ?? '' })
  }
  const [group, action, selector] = positionals
  if (group !== 'pr' || action === undefined) return undefined
  const next = args[args.indexOf(action) + 1]
  return next === '--help' || next === '-h' ? undefined : { action, selector, flags }
}

/** The values the command gives a flag, by any of its names, in their order. */
export const valuesOf = ({ flags }: PullRequestCommand, ...names: string[]): string[] =>
  flags.filter(({ name }) => names.includes(name)).map(({ value }) => value)

/** A `gh pr` command in a shell command, and whether `pnpm gh-pr` runs it, which checks its text. */
export interface ShellPullRequestCommand extends PullRequestCommand {
  isThroughGhPr: boolean
}

/** Each `gh pr` command in the shell command, those `pnpm gh-pr` runs included. */
export const pullRequestCommandsIn = (command: string): ShellPullRequestCommand[] =>
  simpleCommandsOf(command).flatMap(words => {
    // Variables set for the command come before it, but `U=$(gh pr create …)` runs it to set one.
    const [first = '', ...rest] = words.slice(words.findIndex(word => !/^\w+=(?!\$\(gh$)/.test(word)))
    const program = first.replace(/^\w+=\$\(/, '')
    // Behind pnpm's own flags and its `run`, if any.
    const [script = '', ...scriptArgs] = rest.slice(rest.findIndex(word => word !== 'run' && !word.startsWith('-')))
    const isThroughGhPr =
      program === 'pnpm' ? script === 'gh-pr' : program === 'node' && script.endsWith('scripts/gh-pr.ts')
    if (program !== 'gh' && !isThroughGhPr) return []
    const found = pullRequestCommandOf(isThroughGhPr ? ['pr', ...scriptArgs] : rest)
    return found ? [{ ...found, isThroughGhPr }] : []
  })

/**
 * The arguments of `gh pr view` that select the pull request the command names: its number, URL or branch, and the
 * repository gh is given, or none for the current branch's.
 */
export const selectorOf = (command: PullRequestCommand): string[] => {
  const { selector } = command
  const repo = valuesOf(command, '--repo', '-R').at(-1)
  return [...(selector ? [selector.replace(/^#/, '')] : []), ...(repo ? ['--repo', repo] : [])]
}

/**
 * A field of the pull request the arguments select, or undefined where gh finds none, as on a branch without one, or
 * fails, as without a network.
 */
export const pullRequestField = (selector: string[], field: 'state' | 'headRefName'): string | undefined => {
  try {
    return execFileSync('gh', ['pr', 'view', ...selector, '--json', field, '--jq', `.${field}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return undefined
  }
}
