/**
 * `pnpm gh-pr create|edit|comment … --body-file <file>`: runs `gh pr` with these arguments and attaches each image on this
 * machine the file shows, so none has to be listed. The hooks on pull requests check it as they do `gh pr`.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { imagesIn, onThisMachine } from './pull-request-images.ts'

const args = process.argv.slice(2)
// Not strict, as gh knows the other flags.
const { values } = parseArgs({
  args,
  strict: false,
  options: { 'body-file': { type: 'string', short: 'F' } }
})
const bodyFile = values['body-file']
if (typeof bodyFile !== 'string') throw new Error('`pnpm gh-pr` reads the images to attach from a --body-file.')
const attachments = onThisMachine(imagesIn(readFileSync(bodyFile, 'utf8'))).flatMap(image => ['--attach', image])
const { status, error } = spawnSync('gh', ['pr', ...args, ...attachments], { stdio: 'inherit' })
if (error) throw error
process.exit(status ?? 1)
