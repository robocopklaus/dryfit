/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a `gh pr create`, `edit` or `comment` whose text shows
 * an image on this machine that it does not attach, as gh then publishes the path, the user's name in it, in place of
 * the image, or one it links on the pull request's own branch, which GitHub deletes on merge.
 */
import { spawnSync } from 'node:child_process'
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

/** The path or URL of each image the Markdown shows, those in code aside. */
const imagesIn = (markdown: string): string[] =>
  [...markdown.replaceAll(/`[^`\n]*`/g, '').matchAll(/!\[[^\n]*?\]\((?:<([^>\n]+)>|([^)\s]+))/g)].map(
    ([, bracketed, bare]) => bracketed ?? bare ?? ''
  )

const isOnThisMachine = (image: string): boolean => !/^https?:/.test(image)

/** Whether the URL shows a file as it is on the branch, on GitHub's page for it or as the bare file. */
const isOnBranch = (url: string, branch: string): boolean => {
  const file =
    /^https:\/\/(?:github\.com(?:\/[^/]+){2}\/(?:blob|raw)|raw\.githubusercontent\.com(?:\/[^/]+){2})\/(?:refs\/heads\/)?(.+)/.exec(
      url
    )?.[1]
  return branch !== '' && file !== undefined && file.startsWith(`${branch}/`)
}

/**
 * Why the command may not run, or undefined where it may. It expands no variable: a path counts as attached where it is
 * written the same way in both places. Each heredoc counts as text of the pull request, as it may be the body or write
 * the body file; a body from another program, such as `"$(cat body.md)"`, goes unread. The pull request's branch is the
 * one its `--head` names, otherwise the current one, given as empty where there is none.
 */
export const objectionTo = (
  command: string,
  read: (path: string) => string,
  currentBranch: () => string
): string | undefined => {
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
    const images = texts.flatMap(imagesIn)
    const branch = valuesOf(published, '--head', '-H')[0] ?? currentBranch()
    const doomed = images.find(image => isOnBranch(image, branch))
    if (doomed !== undefined)
      return `Merging deletes the branch ${branch} and with it the image ${doomed}: show the file on this machine in its place, with --attach.`
    const missing = new Set(images.filter(isOnThisMachine).filter(path => !attached.has(normalize(path))))
    if (missing.size > 0) {
      const flags = [...missing].map(path => `--attach '${path}'`).join(' ')
      return `The text shows images the command does not attach. Add, each path written out: ${flags}`
    }
  }
  return undefined
}

if (import.meta.main) {
  const objection = objectionTo(
    commandFromStdin(),
    path => readFileSync(path, 'utf8'),
    // Empty outside a repository too, where git fails.
    () => spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).stdout.trim()
  )
  if (objection !== undefined) {
    console.error(objection)
    process.exit(2)
  }
}
