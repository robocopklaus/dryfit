import { hasFurnishing, slugOf, wholeHomeSchema } from '../domain/index.ts'
import { db, deleteHome, loadHome, saveFurnishing, saveHome, saveProduct, saveRoom, saveStorey } from './db.server.ts'
import { type ReadModel, readModels } from './product-models.server.ts'
import { savedDifferences } from './saved-differences.ts'
import type { Page, SeedResult } from './seed-result.ts'

/**
 * Validates a whole Home and its Products' models, then saves it with its Products, their models and its Furnishings in
 * place of any Home saved under its name and returns every page it has. An invalid Home or model comes back with every
 * issue, and, unless it should replace what is saved, a saved value that differs from the Home's or that it lacks with
 * where it lies; a Home the database refuses throws. Each of these saves nothing.
 *
 * The Home's page comes first, then the same cut away above each Storey but the highest, lowest first, and, when one of
 * its Rooms has a Furnishing, the same furnished. Then come each Storey's page in 3D, with its Plan and, when one of its
 * Rooms has a Furnishing, both furnished, followed by its Rooms', each in 3D and with its Plan, both empty and then with
 * each of its Furnishings, followed by the Plan with that one's last Piece picked.
 */
export const seedHome = async (input: unknown, readModel: ReadModel, shouldReplace: boolean): Promise<SeedResult> => {
  const parsed = wholeHomeSchema.safeParse(input)
  if (!parsed.success) return { outcome: 'invalid', issues: parsed.error.issues }
  const home = parsed.data
  const homeSlug = slugOf(home.name)
  const saved = await loadHome(homeSlug)
  const differences = saved && !shouldReplace ? savedDifferences(home, saved) : []
  if (differences.length > 0) return { outcome: 'differs', differences }
  const products = home.products ?? []
  const { models, issues } = await readModels(products, readModel)
  if (issues.length > 0) return { outcome: 'invalid', issues }
  const homePath = `/homes/${homeSlug}`
  const pages: Page[] = [
    { name: home.name, path: homePath },
    // Cut away above the highest Storey, the Home shows whole, as on its own page.
    ...home.storeys
      .toSorted((a, b) => a.elevation - b.elevation)
      .slice(0, -1)
      .map(({ name }) => ({ name: `${home.name} up to ${name}`, path: `${homePath}?upTo=${slugOf(name)}` })),
    ...(hasFurnishing(home.storeys.flatMap(storey => storey.rooms))
      ? [{ name: `${home.name} furnished`, path: `${homePath}?furnished=true` }]
      : [])
  ]
  await db.transaction(async executor => {
    if (saved) await deleteHome(saved.id, executor)
    const homeId = await saveHome({ name: home.name, groundLevel: home.groundLevel }, executor)
    // The Home is saved anew, so an id the file gives a Product, Room or Furnishing names nothing saved.
    for (const [i, product] of products.entries())
      await saveProduct(homeId, { ...product, id: undefined }, models[i], executor)
    for (const { rooms, ...storey } of home.storeys) {
      const storeyId = await saveStorey(homeId, storey, executor)
      const storeyPath = `${homePath}/storeys/${slugOf(storey.name)}`
      pages.push(
        { name: storey.name, path: storeyPath },
        { name: `${storey.name} plan`, path: `${storeyPath}?view=plan` }
      )
      if (hasFurnishing(rooms))
        pages.push(
          { name: `${storey.name} furnished`, path: `${storeyPath}?furnished=true` },
          { name: `${storey.name} plan furnished`, path: `${storeyPath}?view=plan&furnished=true` }
        )
      for (const room of rooms) {
        const roomId = await saveRoom(storeyId, { ...room, id: undefined }, executor)
        const roomPath = `${storeyPath}/rooms/${slugOf(room.name)}`
        pages.push({ name: room.name, path: roomPath }, { name: `${room.name} plan`, path: `${roomPath}?view=plan` })
        for (const furnishing of room.furnishings ?? []) {
          await saveFurnishing(roomId, { ...furnishing, id: undefined }, executor)
          const furnishingSlug = slugOf(furnishing.name)
          pages.push(
            { name: `${room.name} with ${furnishing.name}`, path: `${roomPath}?furnishing=${furnishingSlug}` },
            {
              name: `${room.name} plan with ${furnishing.name}`,
              path: `${roomPath}?view=plan&furnishing=${furnishingSlug}`
            }
          )
          const last = furnishing.pieces.length
          if (last > 0)
            pages.push({
              name: `${room.name} plan with ${furnishing.name} piece ${last}`,
              path: `${roomPath}?view=plan&furnishing=${furnishingSlug}&piece=${last}`
            })
        }
      }
    }
  })
  return { outcome: 'saved', pages }
}
