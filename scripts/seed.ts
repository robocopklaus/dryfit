/** Saves the sample Home in place of any saved before, and prints the path and name of each of its pages. */
import { db } from '../src/lib/db.server.ts'
import { saveSampleHome } from './save-sample-home.ts'

try {
  for (const { path, name } of await saveSampleHome()) console.log(`${path} ${name}`)
} finally {
  await db.$client.end()
}
