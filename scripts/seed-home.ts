import { slugOf, wholeHomeSchema } from '../src/domain/index.ts'
import { db, deleteHome, loadHome, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'

interface Page {
  /**
   * The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's name on its Plan, and ` up to `
   * and a Storey's name after the Home's when the page cuts away the Storeys above that one.
   */
  name: string
  path: string
}

/**
 * Validates a whole Home, then saves it in place of any Home saved under its name and returns the path of every page it
 * has: its own, its Storeys' and their Rooms'. An invalid Home throws with every issue, one the database refuses throws
 * as well, and either saves nothing. The Home's page comes first, then the same cut away above each Storey but the
 * highest, lowest first, then each Storey's page in 3D and with its Plan, followed by its Rooms'.
 */
export const seedHome = async (input: unknown): Promise<Page[]> => {
  const home = wholeHomeSchema.parse(input)
  const homeSlug = slugOf(home.name)
  const homePath = `/homes/${homeSlug}`
  const pages: Page[] = [
    { name: home.name, path: homePath },
    // Cut away above the highest Storey, the Home shows whole, as on its own page.
    ...home.storeys
      .toSorted((a, b) => a.elevation - b.elevation)
      .slice(0, -1)
      .map(({ name }) => ({ name: `${home.name} up to ${name}`, path: `${homePath}?upTo=${slugOf(name)}` }))
  ]
  const saved = await loadHome(homeSlug)
  await db.transaction(async executor => {
    if (saved) await deleteHome(saved.id, executor)
    const homeId = await saveHome({ name: home.name, groundLevel: home.groundLevel }, executor)
    for (const { rooms, ...storey } of home.storeys) {
      const storeyId = await saveStorey(homeId, storey, executor)
      const storeyPath = `${homePath}/storeys/${slugOf(storey.name)}`
      pages.push(
        { name: storey.name, path: storeyPath },
        { name: `${storey.name} plan`, path: `${storeyPath}?view=plan` }
      )
      for (const room of rooms) {
        // The Home is saved anew, so an id the file gives a Room names no saved Room.
        await saveRoom(storeyId, { ...room, id: undefined }, executor)
        pages.push({ name: room.name, path: `${storeyPath}/rooms/${slugOf(room.name)}` })
      }
    }
  })
  return pages
}
