/**
 * `pnpm check-home [file…]`: checks the Home in each JSON file, or without one in each JSON file in `local/`, as
 * `pnpm seed <file>` would before saving it, and reports every issue with its file and path. It saves nothing. The
 * post-merge hook in `package.json` runs it, so a Home kept in `local/` that a merged change rejects shows at once.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { wholeHomeSchema } from '../src/domain/index.ts'

const { positionals } = parseArgs({ allowPositionals: true })
const files =
  positionals.length > 0 || !existsSync('local')
    ? positionals
    : readdirSync('local')
        .filter(name => name.endsWith('.json'))
        .map(name => join('local', name))

for (const file of files) {
  const { error } = wholeHomeSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')))
  for (const { path, message } of error?.issues ?? []) {
    console.error(`${file}: ${path.join('.')}: ${message}`)
    process.exitCode = 1
  }
}
