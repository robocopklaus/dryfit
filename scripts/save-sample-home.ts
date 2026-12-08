import { slugOf } from '../src/domain/index.ts'
import { deleteHome, loadHomes, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'

interface Page {
  /** The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's name on its Plan. */
  name: string
  path: string
}

/**
 * Saves the sample Home in place of any saved before and returns the path of every page it has: its own, its Storeys'
 * and their Rooms'. The Home's page comes first, then each Storey's page in 3D and with its Plan, followed by its Rooms'.
 */
export const saveSampleHome = async (): Promise<Page[]> => {
  for (const { id, name } of await loadHomes()) if (name === sampleHome.name) await deleteHome(id)
  const homeId = await saveHome({ name: sampleHome.name })
  const homePath = `/homes/${slugOf(sampleHome.name)}`
  const pages: Page[] = [{ name: sampleHome.name, path: homePath }]
  for (const { rooms, ...storey } of sampleHome.storeys) {
    const storeyId = await saveStorey(homeId, storey)
    const storeyPath = `${homePath}/storeys/${slugOf(storey.name)}`
    pages.push(
      { name: storey.name, path: storeyPath },
      { name: `${storey.name} plan`, path: `${storeyPath}?view=plan` }
    )
    for (const room of rooms) {
      await saveRoom(storeyId, room)
      pages.push({ name: room.name, path: `${storeyPath}/rooms/${slugOf(room.name)}` })
    }
  }
  return pages
}
