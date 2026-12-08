import { slugOf, wholeHomeSchema } from '../src/domain/index.ts'
import { deleteHome, loadHome, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'

interface Page {
  /** The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's name on its Plan. */
  name: string
  path: string
}

/**
 * Validates a whole Home, then saves it in place of any Home saved under its name and returns the path of every page it
 * has: its own, its Storeys' and their Rooms'. An invalid Home throws with every issue and saves nothing. The Home's page
 * comes first, then each Storey's page in 3D and with its Plan, followed by its Rooms'.
 */
export const seedHome = async (input: unknown): Promise<Page[]> => {
  const home = wholeHomeSchema.parse(input)
  const homeSlug = slugOf(home.name)
  const saved = await loadHome(homeSlug)
  if (saved) await deleteHome(saved.id)
  const homeId = await saveHome({ name: home.name })
  const homePath = `/homes/${homeSlug}`
  const pages: Page[] = [{ name: home.name, path: homePath }]
  for (const { rooms, ...storey } of home.storeys) {
    const storeyId = await saveStorey(homeId, storey)
    const storeyPath = `${homePath}/storeys/${slugOf(storey.name)}`
    pages.push(
      { name: storey.name, path: storeyPath },
      { name: `${storey.name} plan`, path: `${storeyPath}?view=plan` }
    )
    for (const room of rooms) {
      // The Home is saved anew, so an id the file gives a Room names no saved Room.
      await saveRoom(storeyId, { ...room, id: undefined })
      pages.push({ name: room.name, path: `${storeyPath}/rooms/${slugOf(room.name)}` })
    }
  }
  return pages
}
