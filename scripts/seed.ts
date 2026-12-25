/**
 * `pnpm seed [file] [--replace]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home
 * saved under its name, with its Products' models, and prints the path and name of each of its pages. A model's path
 * resolves against the file's directory, or for the sample Home against `scripts/`. An invalid Home, or one whose model
 * is missing, is no GLB or does not measure its Product, is reported with every issue and its path. A file is first
 * compared with the saved Home: without --replace, a saved value that differs from the file's or that the file lacks is
 * reported with where it lies and its saved value instead, and nothing is saved.
 */
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { db } from '../src/lib/db.server.ts'
import type { SeedResult } from '../src/lib/seed-result.ts'
import { seedHome } from '../src/lib/seed.server.ts'
import { sampleHome } from './sample-home.ts'

/** Prints what became of the Home: the path and name of each of its pages, or why it was not saved, failing the run. */
const report = (result: SeedResult): void => {
  if (result.outcome === 'saved') {
    for (const { path, name } of result.pages) console.log(`${path} ${name}`)
    return
  }
  process.exitCode = 1
  if (result.outcome === 'invalid') {
    console.error(z.prettifyError(result))
    return
  }
  for (const { where, isOnlySaved, saved } of result.differences)
    console.error(
      `✖ ${isOnlySaved ? 'Only saved' : 'The saved value differs'}\n  → ${where}\n  saved: ${JSON.stringify(saved)}`
    )
  console.error('Copy each saved value into the file, or seed with --replace to discard it.')
}

try {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { replace: { type: 'boolean' } } })
  const [file] = z.array(z.string().min(1)).max(1).parse(positionals)
  const home: unknown = file === undefined ? sampleHome : JSON.parse(readFileSync(file, 'utf8'))
  const directory = file === undefined ? import.meta.dirname : dirname(file)
  report(
    await seedHome(home, path => readFile(resolve(directory, path)), file === undefined || values.replace === true)
  )
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query hides why, such as a database that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
