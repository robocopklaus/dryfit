/** What the PreToolUse hooks on pull requests (`.claude/settings.json`) read from the Bash command about to run. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

const hookInputSchema = z.looseObject({ tool_input: z.looseObject({ command: z.string() }) })

/** The Bash command Claude Code is about to run, as it hands it to a PreToolUse hook on stdin. */
export const commandFromStdin = (): string =>
  hookInputSchema.safeParse(JSON.parse(readFileSync(0, 'utf8'))).data?.tool_input.command ?? ''

/** A heredoc: what follows its start on that line, and its text. */
const heredoc = /<<-?\s*(?<quote>['"]?)(?<end>\w+)\k<quote>(?<line>[^\n]*)\n(?<text>(?:.*\n)*?)[ \t]*\k<end>(?=\s|$)/g

/** The text of each heredoc in the command. */
export const heredocsIn = (command: string): string[] =>
  [...command.matchAll(heredoc)].map(({ groups }) => groups?.text ?? '')

/**
 * The words of each simple command in the shell command: split at `;`, `&`, `|` and line breaks outside quotes, with
 * the quotes removed. A heredoc's text is left out and an escaped line break joins two lines; other escapes and nested
 * quotes are not read, so a word may come out wrong, never a command too many.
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
  for (const char of command.replaceAll(heredoc, '$<line>').replaceAll('\\\n', ' ')) {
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

/** The flags of gh and of the `gh pr` commands the hooks read that take no value. */
const flagsWithoutValue = new Set(
  (
    '--help -h --remove-milestone --undo --draft -d --fill -f --fill-first --fill-verbose --web -w --editor -e ' +
    '--dry-run --no-maintainer-edit --edit-last --create-if-none'
  ).split(' ')
)

/** A `gh pr` command: such as `edit`, the pull request it selects, if any, and its flags with their values. */
export interface PullRequestCommand {
  /** Whether `pnpm gh-pr` runs it, which attaches the images of its body file. */
  isAttachingImages: boolean
  action: string
  selector: string | undefined
  flags: Flag[]
}

interface Flag {
  name: string
  value: string
}

/**
 * Each `gh pr` command in the shell command, those `pnpm gh-pr` runs included, but one that asks for its help, which
 * runs nothing: with the flag right after its action, as further on it may be a word of a title that `simpleCommandsOf`
 * splits wrong.
 */
export const pullRequestCommandsIn = (command: string): PullRequestCommand[] =>
  simpleCommandsOf(command).flatMap(words => {
    // Variables set for the command come before it.
    const [program, ...rest] = words.slice(words.findIndex(word => !/^\w+=/.test(word)))
    // Behind pnpm's own flags and its `run`, if any.
    const [script = '', ...scriptArgs] = rest.slice(rest.findIndex(word => word !== 'run' && !word.startsWith('-')))
    const isAttachingImages =
      program === 'pnpm' ? script === 'gh-pr' : program === 'node' && script.endsWith('scripts/gh-pr.ts')
    if (program !== 'gh' && !isAttachingImages) return []
    const args = isAttachingImages ? ['pr', ...scriptArgs] : rest
    const positionals: string[] = []
    const flags: Flag[] = []
    for (let i = 0; i < args.length; i++) {
      const arg = args[i] ?? ''
      const [, name, value] = /^(--[^=]+)=(.*)$/s.exec(arg) ?? []
      if (!arg.startsWith('-')) positionals.push(arg)
      else if (name !== undefined) flags.push({ name, value: value ?? '' })
      else if (!flagsWithoutValue.has(arg)) flags.push({ name: arg, value: args[++i] ?? '' })
    }
    const [group, action, selector] = positionals
    if (group !== 'pr' || action === undefined) return []
    const next = args[args.indexOf(action) + 1]
    return next === '--help' || next === '-h' ? [] : [{ isAttachingImages, action, selector, flags }]
  })

/**
 * The arguments of `gh pr view` that select the pull request the command names: its number, URL or branch, and the
 * repository gh is given, or none for the current branch's.
 */
export const selectorOf = ({ selector, flags }: PullRequestCommand): string[] => {
  const repo = flags.findLast(({ name }) => name === '-R' || name === '--repo')?.value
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
