/**
 * `pnpm seed [file] [--replace]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home
 * saved under its name, with its Products' models, and prints the path and name of each of its pages. A model's path
 * resolves against the file's directory, or for the sample Home against `scripts/`. An invalid Home, or one whose model
 * is missing, is no GLB or does not measure its Product, is reported with every issue and its path. A file is first
 * compared with the saved Home: without --replace, a saved value that differs from the file's or that the file lacks is
 * reported with where it lies and its saved value instead, and nothing is saved.
 */
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { hasFurnishing, slugOf, wholeHomeSchema } from '../src/domain/index.ts'
import {
  db,
  deleteHome,
  loadHome,
  saveFurnishing,
  saveHome,
  saveProduct,
  saveRoom,
  saveStorey
} from '../src/lib/db.server.ts'
import { readModels } from './product-models.ts'
import { savedDifferences } from './saved-differences.ts'
import { sampleHome } from './sample-home.ts'

interface Page {
  /**
   * The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's or Room's name on its Plan,
   * ` furnished` when it shows its Rooms furnished, ` up to ` and a Storey's name after the Home's when the page cuts
   * away the Storeys above that one, and ` with ` and a Furnishing's name at the end when a Room's page shows that
   * Furnishing, then ` piece ` and a Piece's number when that Piece is picked on its Plan.
   */
  name: string
  path: string
}

/**
 * Validates a whole Home and its Products' models, read from the directory, then saves it with its Products, their
 * models and its Furnishings in place of any Home saved under its name and returns the path of every page it has: its
 * own, its Storeys' and their Rooms'. An invalid Home or model throws with every issue, one the database refuses throws
 * as well, and either saves nothing. The Home's page comes first, then the same cut away above each Storey but the
 * highest, lowest first, and, when one of its Rooms has a Furnishing, the same furnished. Then come each Storey's page
 * in 3D, with its Plan and, when one of its Rooms has a Furnishing, both furnished, followed by its Rooms', each in 3D
 * and with its Plan, both empty and then with each of its Furnishings, followed by the Plan with that one's last Piece
 * picked.
 */
const seedHome = async (input: unknown, directory: string): Promise<Page[]> => {
  const home = wholeHomeSchema.parse(input)
  const products = home.products ?? []
  const { models, issues } = await readModels(products, directory)
  if (issues.length > 0) throw new z.ZodError(issues)
  const homeSlug = slugOf(home.name)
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
  const saved = await loadHome(homeSlug)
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
  return pages
}

try {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { replace: { type: 'boolean' } } })
  const [file] = z.array(z.string().min(1)).max(1).parse(positionals)
  const home: unknown = file === undefined ? sampleHome : JSON.parse(readFileSync(file, 'utf8'))
  const differences = file === undefined || values.replace ? [] : await savedDifferences(home)
  for (const { where, isOnlySaved, saved } of differences)
    console.error(
      `✖ ${isOnlySaved ? 'Only saved' : 'The saved value differs'}\n  → ${where}\n  saved: ${JSON.stringify(saved)}`
    )
  if (differences.length > 0) {
    console.error('Copy each saved value into the file, or seed with --replace to discard it.')
    process.exitCode = 1
  } else
    for (const { path, name } of await seedHome(home, file === undefined ? import.meta.dirname : dirname(file)))
      console.log(`${path} ${name}`)
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query hides why, such as a database that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
