/**
 * `pnpm seed [file] [--replace]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home
 * saved under its name, and prints the path and name of each of its pages. An invalid Home is reported with every issue
 * and its path. A file is first compared with the saved Home: without --replace, a saved value that differs from the
 * file's or that the file lacks is reported with its path and saved value instead, and nothing is saved.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { db } from '../src/lib/db.server.ts'
import { savedDifferences } from './saved-differences.ts'
import { sampleHome } from './sample-home.ts'
import { seedHome } from './seed-home.ts'

try {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { replace: { type: 'boolean' } } })
  const [file] = z.array(z.string().min(1)).max(1).parse(positionals)
  const home: unknown = file === undefined ? sampleHome : JSON.parse(readFileSync(file, 'utf8'))
  const differences = file === undefined || values.replace ? [] : await savedDifferences(home)
  for (const { path, isOnlySaved, saved } of differences)
    console.error(
      isOnlySaved
        ? `✖ Only saved\n  → in ${path}\n  saved: ${JSON.stringify(saved)}`
        : `✖ The saved value differs\n  → at ${path}\n  saved: ${JSON.stringify(saved)}`
    )
  if (differences.length > 0) {
    console.error('Copy each saved value into the file, or seed with --replace to discard it.')
    process.exitCode = 1
  } else for (const { path, name } of await seedHome(home)) console.log(`${path} ${name}`)
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query hides why, such as a database that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
