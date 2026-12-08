/** Saves the sample Home in place of any saved before, and prints the path and name of each of its pages. */
import { db, deleteHome, loadHomes } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'
import { saveSampleHome } from './save-sample-home.ts'

try {
  for (const { id, name } of await loadHomes()) if (name === sampleHome.name) await deleteHome(id)
  for (const { path, name } of (await saveSampleHome()).pages) console.log(`${path} ${name}`)
} finally {
  await db.$client.end()
}
