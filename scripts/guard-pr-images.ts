/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a Bash command that publishes a pull request's body or
 * comment with an image on this machine that it does not attach, as gh then publishes the path, the user's name in it,
 * in place of the image.
 */
import { readFileSync } from 'node:fs'
import { commandFromStdin } from './guard-closed-pr.ts'

const isPublishing = (command: string): boolean => /\bgh\s+pr\s+(create|edit|comment)\b/.test(command)

/** The values the command gives the flag, without quotes. */
const valuesOf = (command: string, flag: string): string[] =>
  [...command.matchAll(new RegExp(`(?:^|\\s)(?:${flag})[=\\s]\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"';&|)]+))`, 'g'))].map(
    ([, double, single, bare]) => double ?? single ?? bare ?? ''
  )

/**
 * Why the command may not run, or undefined where it may. It reads the text of the whole command, which holds a body
 * given inline or in a heredoc, and the body file, and expands no variable in either.
 */
export const objectionTo = (command: string, read: (path: string) => string): string | undefined => {
  if (!isPublishing(command)) return undefined
  const texts = [command]
  for (const path of valuesOf(command, '--body-file|-F').filter(value => value !== '-'))
    try {
      texts.push(read(path))
    } catch {
      return `Cannot read the body file ${path}: write it in a command before this one, and give its full path without a variable.`
    }
  const attached = new Set(valuesOf(command, '--attach').map(value => value.replace(/#.*/, '')))
  const missing = texts
    .flatMap(text => [...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map(([, path = '']) => path))
    .filter(path => !/^https?:/.test(path) && !attached.has(path))
  return missing.length > 0
    ? `The body shows images the command does not attach. Add, each path written out: ${[...new Set(missing)].map(path => `--attach ${path}`).join(' ')}`
    : undefined
}

if (import.meta.main) {
  const objection = objectionTo(commandFromStdin(), path => readFileSync(path, 'utf8'))
  if (objection !== undefined) {
    console.error(objection)
    process.exit(2)
  }
}
