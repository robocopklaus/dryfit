import { isDeepStrictEqual } from 'node:util'
import { slugOf, wholeHomeSchema, type Room, type SavedRoom } from '../src/domain/index.ts'
import { loadHome } from '../src/lib/db.server.ts'

/** A value saved past the file of a Home: one that differs from the file's, or that the file lacks. */
export interface SavedDifference {
  /** Where the value lies in the file, or for one the file lacks, the list it belongs in. */
  path: string
  isOnlySaved: boolean
  /** The saved value, in the shape the file holds it. */
  saved: unknown
}

/** A Room as a file holds it, without the id and slug saving gives it. */
const asInFile = ({ id: _id, slug: _slug, ...room }: SavedRoom): Room => room

/**
 * Validates a whole Home, then compares it with the Home saved under its name, if there is one, and returns each saved
 * value that differs from the file's or that the file lacks. Storeys and Rooms are matched by Name and compared exactly.
 */
export const savedDifferences = async (input: unknown): Promise<SavedDifference[]> => {
  const home = wholeHomeSchema.parse(input)
  const saved = await loadHome(slugOf(home.name))
  const storeySlugs = home.storeys.map(({ name }) => slugOf(name))
  const storeys = home.storeys.flatMap(({ name, elevation, rooms }, i): SavedDifference[] => {
    const savedStorey = saved?.storeys.find(({ slug }) => slug === slugOf(name))
    const savedRooms = savedStorey?.rooms ?? []
    const slugs = rooms.map(room => slugOf(room.name))
    return [
      ...(savedStorey && savedStorey.elevation !== elevation
        ? [{ path: `storeys[${i}].elevation`, isOnlySaved: false, saved: savedStorey.elevation }]
        : []),
      ...rooms.flatMap(({ id: _id, ...room }, j) => {
        const savedRoom = savedRooms.find(({ slug }) => slug === slugs[j])
        return savedRoom && !isDeepStrictEqual(asInFile(savedRoom), room)
          ? [{ path: `storeys[${i}].rooms[${j}]`, isOnlySaved: false, saved: asInFile(savedRoom) }]
          : []
      }),
      ...savedRooms
        .filter(({ slug }) => !slugs.includes(slug))
        .map(savedRoom => ({ path: `storeys[${i}].rooms`, isOnlySaved: true, saved: asInFile(savedRoom) }))
    ]
  })
  const onlySaved = (saved?.storeys ?? [])
    .filter(({ slug }) => !storeySlugs.includes(slug))
    .map(({ name, elevation, rooms }) => ({
      path: 'storeys',
      isOnlySaved: true,
      saved: { name, elevation, rooms: rooms.map(asInFile) }
    }))
  // A Ground level only in the file is new, as a Room only in the file is.
  const groundLevel =
    saved?.groundLevel !== undefined && saved.groundLevel !== home.groundLevel
      ? [{ path: 'groundLevel', isOnlySaved: false, saved: saved.groundLevel }]
      : []
  return [...groundLevel, ...storeys, ...onlySaved]
}
