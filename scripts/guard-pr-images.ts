/**
 * A Claude Code PreToolUse hook (`.claude/settings.json`): blocks a `gh pr create`, `edit` or `comment` whose text shows
 * an image on this machine that it does not attach, as gh then publishes the path, the user's name in it, in place of
 * the image, or one it links on the pull request's own branch, which GitHub deletes on merge.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, normalize } from 'node:path'
import {
  commandFromStdin,
  heredocsIn,
  pullRequestCommandsIn,
  pullRequestField,
  selectorOf,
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

/** The branch and path of a file on GitHub the URL shows, on its page or as the bare file, as in `docs/x/a.png`. */
const branchAndPathOf = (url: string): string | undefined =>
  /^https:\/\/(?:github\.com(?:\/[^/]+){2}\/(?:blob|raw)|raw\.githubusercontent\.com(?:\/[^/]+){2})\/(?:refs\/heads\/)?(.+)/.exec(
    url
  )?.[1]

/** The path of each file the shell command redirects output to, as it is written there. */
const redirectsIn = (command: string): string[] =>
  [...command.matchAll(/>\s*["']?([^\s"']+)/g)].map(([, path]) => path ?? '')

type Environment = Readonly<Record<string, string | undefined>>

/**
 * The path with its variables expanded: one from the environment, unless the command sets it, or one the command's first
 * statement alone sets, such as `T=/tmp; …`. Any other stays as written, as which value it holds takes running the command.
 */
const expanded = (path: string, command: string, environment: Environment): string =>
  path.replaceAll(/\$(?:(\w+)|\{(\w+)\})/g, (variable: string, bare?: string, braced?: string) => {
    const name = bare ?? braced ?? ''
    const assignments = command.match(new RegExp(`\\b${name}=`, 'g')) ?? []
    if (assignments.length === 0) return environment[name] ?? variable
    const [, first, value = ''] = /^\s*(\w+)=["']?([^\s;&"']+)["']?\s*[;&\n]/.exec(command) ?? []
    // Without the command, as `T=$T/x` would never end.
    return assignments.length === 1 && first === name ? expanded(value, '', environment) : variable
  })

/**
 * Why the command may not run, or undefined where it may. It expands variables in the path of a body file alone: a path
 * counts as attached where it is written the same way in both places. A body file it cannot read passes where a heredoc
 * of the command writes one of its name behind a variable. Each heredoc counts as text of the pull request, as it may be
 * the body or write the body file; a body from another program, such as `"$(cat body.md)"`, goes unread. It asks for the
 * pull request's branch only when the text shows an image on GitHub.
 */
export const objectionTo = (
  command: string,
  read: (path: string) => string,
  branchOf: (published: PullRequestCommand) => string | undefined,
  environment: Environment
): string | undefined => {
  const redirected = new Set(redirectsIn(command))
  // Without what `redirectsIn` takes along where the next command follows the path at once, as in `> x.md; gh …`.
  const rewritten = new Set([...redirected].map(path => expanded(path.replace(/[;&|].*/, ''), command, environment)))
  const namesBehindVariables = command
    .split('\n')
    .filter(line => line.includes('<<'))
    .flatMap(redirectsIn)
    .filter(path => path.includes('$'))
    .map(path => basename(path))
  for (const published of pullRequestCommandsIn(command).filter(({ action }) => publishingActions.has(action))) {
    const texts = [...heredocsIn(command), ...valuesOf(published, '--body', '-b')]
    for (const path of valuesOf(published, '--body-file', '-F')) {
      if (path === '-' || redirected.has(path)) continue
      try {
        const file = expanded(path, command, environment)
        // What it holds now is not what gh will read.
        if (rewritten.has(file)) throw new Error(`The command writes ${file}.`)
        texts.push(read(file))
      } catch {
        if (namesBehindVariables.includes(basename(path))) continue
        return `Cannot read the body file ${path}: give its full path, without a variable.`
      }
    }
    const attached = new Set(valuesOf(published, '--attach').map(value => normalize(value.replace(/#.*/, ''))))
    const images = texts.flatMap(imagesIn)
    const onGitHub = images.filter(image => branchAndPathOf(image) !== undefined)
    const branch = onGitHub.length > 0 ? branchOf(published) : undefined
    // `main` stays, also where the command creates the branch it then opens the pull request from.
    const onBranch = branch && branch !== 'main' && onGitHub.find(url => branchAndPathOf(url)?.startsWith(`${branch}/`))
    if (onBranch)
      return `Merging deletes the branch ${branch} and with it the image ${onBranch}: show the file on this machine in its place, with --attach.`
    const missing = new Set(images.filter(isOnThisMachine).filter(path => !attached.has(normalize(path))))
    if (missing.size > 0) {
      const flags = [...missing].map(path => `--attach '${path}'`).join(' ')
      return `The text shows images the command does not attach. Add, each path written out: ${flags}`
    }
  }
  return undefined
}

/** The branch a new pull request is opened from, or that of the one the command names. */
const branchOf = (published: PullRequestCommand): string | undefined => {
  if (published.action !== 'create' && published.action !== 'new')
    return pullRequestField(selectorOf(published), 'headRefName')
  const [head] = valuesOf(published, '--head', '-H')
  // A fork's branch comes after its owner and a colon.
  return head?.replace(/^[^:]*:/, '') ?? execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim()
}

if (import.meta.main) {
  // oxlint-disable-next-line node/no-process-env -- the shell expands the command's variables from it
  const objection = objectionTo(commandFromStdin(), path => readFileSync(path, 'utf8'), branchOf, process.env)
  if (objection !== undefined) {
    console.error(objection)
    process.exit(2)
  }
}
