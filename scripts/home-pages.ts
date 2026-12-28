import { hasFurnishing, slugOf, type WholeHome } from '../src/domain/index.ts'

export interface Page {
  /**
   * The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's or Room's name on its Plan,
   * ` furnished` when it shows its Rooms furnished, and ` with ` and a Furnishing's name at the end when a Room's page
   * shows that Furnishing, then ` piece ` and a Piece's number when that Piece is picked on its Plan.
   */
  name: string
  path: string
}

/**
 * The pages of a Home that `pnpm seed` prints and `pnpm screenshot` takes, a selection of those the app has.
 *
 * The Home's page comes first, then, when one of its Rooms has a Furnishing, the same furnished. Then come each
 * Storey's page in 3D, with its Plan and, when one of its Rooms has a Furnishing, both furnished, followed by its
 * Rooms', each in 3D and with its Plan, both empty and then with each of its Furnishings, followed by the Plan with that
 * one's last Piece picked.
 */
export const pagesOf = (home: WholeHome): Page[] => {
  const homePath = `/homes/${slugOf(home.name)}`
  const pages: Page[] = [
    { name: home.name, path: homePath },
    ...(hasFurnishing(home.storeys.flatMap(storey => storey.rooms))
      ? [{ name: `${home.name} furnished`, path: `${homePath}?furnished=true` }]
      : [])
  ]
  for (const { name, rooms } of home.storeys) {
    const storeyPath = `${homePath}/storeys/${slugOf(name)}`
    pages.push({ name, path: storeyPath }, { name: `${name} plan`, path: `${storeyPath}?view=plan` })
    if (hasFurnishing(rooms))
      pages.push(
        { name: `${name} furnished`, path: `${storeyPath}?furnished=true` },
        { name: `${name} plan furnished`, path: `${storeyPath}?view=plan&furnished=true` }
      )
    for (const room of rooms) {
      const roomPath = `${storeyPath}/rooms/${slugOf(room.name)}`
      pages.push({ name: room.name, path: roomPath }, { name: `${room.name} plan`, path: `${roomPath}?view=plan` })
      for (const furnishing of room.furnishings ?? []) {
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
  return pages
}
