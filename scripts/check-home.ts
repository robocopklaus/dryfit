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

/** The problems of the Home in the file, each with its path where it has one, or none when it is valid. */
const problemsOf = (file: string): string[] => {
  let home: unknown
  try {
    home = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    return [String(error)]
  }
  return (wholeHomeSchema.safeParse(home).error?.issues ?? []).map(({ path, message }) =>
    [...(path.length > 0 ? [path.join('.')] : []), message].join(': ')
  )
}

for (const file of files)
  for (const problem of problemsOf(file)) {
    console.error(`${file}: ${problem}`)
    process.exitCode = 1
  }
