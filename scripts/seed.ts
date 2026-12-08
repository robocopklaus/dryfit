/** Saves the sample Home and prints the path and name of each of its Rooms' pages. */
import { db } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'
import { saveSampleHome } from './save-sample-home.ts'

try {
  for (const { path, name } of (await saveSampleHome(sampleHome.name)).rooms) console.log(`${path} ${name}`)
} finally {
  await db.$client.end()
}
