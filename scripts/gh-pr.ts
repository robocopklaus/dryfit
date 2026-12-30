/**
 * `pnpm gh-pr create|edit|comment … --body-file <file>`: runs `gh pr` with these arguments and attaches each image on this
 * machine the file shows, so none has to be listed. It refuses an image linked on the pull request's own branch, which
 * GitHub deletes on merge.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isAbsolute, normalize } from 'node:path'
import {
  pullRequestCommandOf,
  pullRequestField,
  selectorOf,
  valuesOf,
  type PullRequestCommand
} from './pull-request-commands.ts'

/** The path or URL of each image the Markdown shows, those in inline code or between fences aside. */
const imagesIn = (markdown: string): string[] =>
  [
    ...markdown
      .replaceAll(/^ *(`{3,}|~{3,}).*\n[^]*?^ *\1/gm, '')
      .replaceAll(/`[^`\n]*`/g, '')
      .matchAll(/!\[[^\n]*?\]\((?:<([^>\n]+)>|([^)\s]+))/g)
  ].map(([, bracketed, bare]) => bracketed ?? bare ?? '')

/** Those of the images that lie on this machine and that none of the values of `--attach` names, each once. */
const imagesToAttach = (images: string[], attachments: string[]): string[] => {
  // An image's alt text may follow its path.
  const attached = new Set(attachments.map(value => normalize(value.replace(/#.*/, ''))))
  const local = images.filter(image => !/^https?:/.test(image)).map(image => normalize(image))
  return [...new Set(local)].filter(image => !attached.has(image))
}

/** The branch and path of a file on GitHub the URL shows, on its page or as the bare file, as in `docs/x/a.png`. */
const branchAndPathOf = (url: string): string | undefined =>
  /^https:\/\/(?:github\.com(?:\/[^/]+){2}\/(?:blob|raw)|raw\.githubusercontent\.com(?:\/[^/]+){2})\/(?:refs\/heads\/)?(.+)/.exec(
    url
  )?.[1]

/** The branch a new pull request is opened from, or that of the one the command names. */
const branchOf = (command: PullRequestCommand): string | undefined => {
  if (command.action !== 'create' && command.action !== 'new')
    return pullRequestField(selectorOf(command), 'headRefName')
  const head = valuesOf(command, '--head', '-H').at(-1)
  // A fork's branch comes after its owner and a colon.
  return head?.replace(/^[^:]*:/, '') ?? execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim()
}

const args = ['pr', ...process.argv.slice(2)]
const command = pullRequestCommandOf(args)
const bodyFile = command && valuesOf(command, '--body-file', '-F').at(-1)
// Read here, a pipe such as `/dev/stdin` would be empty for gh.
if (!command || !bodyFile || !isAbsolute(bodyFile) || bodyFile.startsWith('/dev/'))
  throw new Error('Give the full path of the body as --body-file.')
const images = imagesIn(readFileSync(bodyFile, 'utf8'))
const onGitHub = images.filter(image => branchAndPathOf(image) !== undefined)
const branch = onGitHub.length > 0 ? branchOf(command) : undefined
const onBranch = branch && onGitHub.find(url => branchAndPathOf(url)?.startsWith(`${branch}/`))
if (onBranch)
  throw new Error(
    `Merging deletes the branch ${branch} and with it the image ${onBranch}: show the file on this machine in its place.`
  )
const missing = imagesToAttach(images, valuesOf(command, '--attach'))
// gh looks for a relative one beside the body file, but for one to attach in the working directory.
const relative = missing.find(image => !isAbsolute(image))
if (relative !== undefined) throw new Error(`Give the full path of the image ${relative}.`)
const attachments = missing.flatMap(image => ['--attach', image])
const { status, error } = spawnSync('gh', [...args, ...attachments], { stdio: 'inherit' })
if (error) throw error
process.exit(status ?? 1)
