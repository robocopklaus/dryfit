/**
 * `pnpm seed [file]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home saved under
 * its name, and prints the path and name of each of its pages. An invalid Home is reported with every issue and its path.
 */
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { db } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'
import { seedHome } from './seed-home.ts'

try {
  const [file] = z.array(z.string().min(1)).max(1).parse(process.argv.slice(2))
  const home: unknown = file === undefined ? sampleHome : JSON.parse(readFileSync(file, 'utf8'))
  for (const { path, name } of await seedHome(home)) console.log(`${path} ${name}`)
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query hides why, such as a database that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
