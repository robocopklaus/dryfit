/**
 * `pnpm check-home [file…]`: checks the Home in each JSON file, or without one in each JSON file in `local/`, as
 * `pnpm seed <file>` would before saving it, its Products' models included, and reports every issue with its file and
 * path, failing. In a valid Home it
 * warns of each Piece that does not fit with its path and what it runs into, which does not fail. It saves nothing. The
 * post-merge hook in `package.json` runs it, so a Home kept in `local/` that a merged change rejects shows at once.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { conflictsOf, wholeHomeSchema } from '../src/domain/index.ts'
import { readModels } from './product-models.ts'

const { positionals } = parseArgs({ allowPositionals: true })
const files =
  positionals.length > 0 || !existsSync('local')
    ? positionals
    : readdirSync('local')
        .filter(name => name.endsWith('.json'))
        .map(name => join('local', name))

/** A finding in a Home file: an issue, which fails the check, or a Piece that does not fit, which does not (ADR 0004). */
interface Finding {
  isWarning: boolean
  path: PropertyKey[]
  message: string
}

/**
 * The issues of the Home in the file, then those of its Products' models, or, once both are valid, what each of its
 * Pieces runs into.
 */
const findingsOf = async (file: string): Promise<Finding[]> => {
  let json: unknown
  try {
    json = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    return [{ isWarning: false, path: [], message: String(error) }]
  }
  const { data: home, error } = wholeHomeSchema.safeParse(json)
  const issues = home ? (await readModels(home.products ?? [], dirname(file))).issues : (error?.issues ?? [])
  if (!home || issues.length > 0) return issues.map(({ path, message }) => ({ isWarning: false, path, message }))
  // Every Piece of a valid Home has a box, so the boxes `conflictsOf` follows come in the order of the Pieces.
  return home.storeys.flatMap((storey, i) =>
    storey.rooms.flatMap((room, j) =>
      (room.furnishings ?? []).flatMap((furnishing, k) =>
        conflictsOf(room, furnishing, home.products ?? []).flatMap((conflicts, l) =>
          conflicts.map(({ message }) => ({
            isWarning: true,
            path: ['storeys', i, 'rooms', j, 'furnishings', k, 'pieces', l],
            message
          }))
        )
      )
    )
  )
}

for (const file of files)
  for (const { isWarning, path, message } of await findingsOf(file)) {
    const at = path.length > 0 ? [path.join('.')] : []
    console.error([file, ...(isWarning ? ['warning'] : []), ...at, message].join(': '))
    if (!isWarning) process.exitCode = 1
  }
