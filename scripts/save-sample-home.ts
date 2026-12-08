import { saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'

interface Page {
  /** The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's name on its Plan. */
  name: string
  path: string
}

interface SavedSampleHome {
  homeId: string
  /** The Home's page, then each Storey's page in 3D and with its Plan, followed by its Rooms' pages. */
  pages: Page[]
}

/** Saves the sample Home and returns its id with the path of every page it has: its own, its Storeys' and their Rooms'. */
export const saveSampleHome = async (): Promise<SavedSampleHome> => {
  const homeId = await saveHome({ name: sampleHome.name })
  const homePath = `/homes/${homeId}`
  const pages: Page[] = [{ name: sampleHome.name, path: homePath }]
  for (const { rooms, ...storey } of sampleHome.storeys) {
    const storeyId = await saveStorey(homeId, storey)
    const storeyPath = `${homePath}/storeys/${storeyId}`
    pages.push(
      { name: storey.name, path: storeyPath },
      { name: `${storey.name} plan`, path: `${storeyPath}?view=plan` }
    )
    for (const room of rooms)
      pages.push({ name: room.name, path: `${storeyPath}/rooms/${await saveRoom(storeyId, room)}` })
  }
  return { homeId, pages }
}
