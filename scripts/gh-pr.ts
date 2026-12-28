/**
 * `pnpm gh-pr create|edit|comment … --body-file <file>`: runs `gh pr` with these arguments and attaches each image on this
 * machine the file shows, so none has to be listed.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { imagesIn, imagesToAttach } from './pull-request-images.ts'

const args = process.argv.slice(2)
// Not strict, as gh knows the other flags.
const { values } = parseArgs({
  args,
  strict: false,
  options: { 'body-file': { type: 'string', short: 'F' }, attach: { type: 'string', multiple: true } }
})
const { 'body-file': bodyFile, attach } = z
  .object({ 'body-file': z.string().default(''), attach: z.array(z.string()).default([]) })
  .parse(values)
// Read here, a pipe such as `/dev/stdin` would be empty for gh.
if (!isAbsolute(bodyFile) || bodyFile.startsWith('/dev/'))
  throw new Error('Give the full path of the body as --body-file.')
const images = imagesToAttach(imagesIn(readFileSync(bodyFile, 'utf8')), attach)
// gh looks for a relative one beside the body file, but for one to attach in the working directory.
const relative = images.find(image => !isAbsolute(image))
if (relative !== undefined) throw new Error(`Give the full path of the image ${relative}.`)
const attachments = images.flatMap(image => ['--attach', image])
const { status, error } = spawnSync('gh', ['pr', ...args, ...attachments], { stdio: 'inherit' })
if (error) throw error
process.exit(status ?? 1)
