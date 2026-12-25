/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a `gh pr create`, `edit` or `comment` whose text shows
 * an image on this machine that it does not attach, as gh then publishes the path, the user's name in it, in place of
 * the image.
 */
import { readFileSync } from 'node:fs'
import { normalize } from 'node:path'
import {
  commandFromStdin,
  heredocsIn,
  pullRequestCommandsIn,
  type PullRequestCommand
} from './pull-request-commands.ts'

const publishingActions = new Set(['create', 'new', 'edit', 'comment'])

const valuesOf = ({ flags }: PullRequestCommand, ...names: string[]): string[] =>
  flags.filter(({ name }) => names.includes(name)).map(({ value }) => value)

/** The paths of the images on this machine that the Markdown shows, those in code aside. */
const localImagesIn = (markdown: string): string[] =>
  [...markdown.replaceAll(/`[^`\n]*`/g, '').matchAll(/!\[[^\n]*?\]\((?:<([^>\n]+)>|([^)\s]+))/g)]
    .map(([, bracketed, bare]) => bracketed ?? bare ?? '')
    .filter(path => !/^https?:/.test(path))

/**
 * Why the command may not run, or undefined where it may. It expands no variable: a path counts as attached where it is
 * written the same way in both places. Each heredoc counts as text of the pull request, as it may be the body or write
 * the body file; a body from another program, such as `"$(cat body.md)"`, goes unread.
 */
export const objectionTo = (command: string, read: (path: string) => string): string | undefined => {
  const redirected = new Set([...command.matchAll(/>\s*["']?([^\s"']+)/g)].map(([, path]) => path))
  for (const published of pullRequestCommandsIn(command).filter(({ action }) => publishingActions.has(action))) {
    const texts = [...heredocsIn(command), ...valuesOf(published, '--body', '-b')]
    for (const path of valuesOf(published, '--body-file', '-F')) {
      if (path === '-' || redirected.has(path)) continue
      try {
        texts.push(read(path))
      } catch {
        return `Cannot read the body file ${path}: give its full path, without a variable, also where this command writes it.`
      }
    }
    const attached = new Set(valuesOf(published, '--attach').map(value => normalize(value.replace(/#.*/, ''))))
    const missing = new Set(texts.flatMap(localImagesIn).filter(path => !attached.has(normalize(path))))
    if (missing.size > 0) {
      const flags = [...missing].map(path => `--attach '${path}'`).join(' ')
      return `The text shows images the command does not attach. Add, each path written out: ${flags}`
    }
  }
  return undefined
}

if (import.meta.main) {
  const objection = objectionTo(commandFromStdin(), path => readFileSync(path, 'utf8'))
  if (objection !== undefined) {
    console.error(objection)
    process.exit(2)
  }
}
