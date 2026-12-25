import { isDeepStrictEqual } from 'node:util'
import { slugOf, type Home, type Room, type SavedRoom, type Storey, type WholeHome } from '../domain/index.ts'
import type { SavedDifference } from './seed-result.server.ts'

const differs = (path: string, saved: unknown): SavedDifference => ({ where: `at ${path}`, isOnlySaved: false, saved })

const onlySaved = (where: string, saved: unknown): SavedDifference => ({ where, isOnlySaved: true, saved })

/** A Room as a file holds it, without the id and slug saving gives it, and without its Furnishings. */
const asInFile = ({ id: _id, slug: _slug, furnishings: _furnishings, ...room }: SavedRoom): Room => room

/** A Room of the file as it is compared, without the id that names no saved Room, and without its Furnishings. */
const asCompared = ({ id: _id, furnishings: _furnishings, ...room }: Room): Room => room

/** The differences between a Storey of the file, at the path, and the saved Storey of the same Name. */
const storeyDifferences = (
  { name, elevation, rooms }: WholeHome['storeys'][number],
  saved: Storey,
  path: string
): SavedDifference[] => {
  const slugs = rooms.map(room => slugOf(room.name))
  return [
    ...(saved.name === name ? [] : [differs(`${path}.name`, saved.name)]),
    ...(saved.elevation === elevation ? [] : [differs(`${path}.elevation`, saved.elevation)]),
    ...rooms.flatMap((room, j) => {
      const savedRoom = saved.rooms.find(({ slug }) => slug === slugs[j])
      return savedRoom && !isDeepStrictEqual(asInFile(savedRoom), asCompared(room))
        ? [differs(`${path}.rooms[${j}]`, asInFile(savedRoom))]
        : []
    }),
    ...saved.rooms
      .filter(({ slug }) => !slugs.includes(slug))
      .map(room => onlySaved(`${room.name} on ${saved.name}, in ${path}.rooms`, asInFile(room)))
  ]
}

/**
 * Compares the whole Home a file holds with the Home saved under its name and returns each saved value that differs from
 * the file's or that the file lacks. Storeys and Rooms are matched by Name and compared exactly; what only the file holds
 * is new. Products and Furnishings are not compared: as nothing but seeding saves them, the file's replace them.
 */
export const savedDifferences = (home: WholeHome, saved: Home): SavedDifference[] => {
  const slugs = home.storeys.map(({ name }) => slugOf(name))
  return [
    ...(saved.name === home.name ? [] : [differs('name', saved.name)]),
    ...(saved.groundLevel === undefined || saved.groundLevel === home.groundLevel
      ? []
      : [differs('groundLevel', saved.groundLevel)]),
    ...home.storeys.flatMap((storey, i) => {
      const savedStorey = saved.storeys.find(({ slug }) => slug === slugs[i])
      return savedStorey ? storeyDifferences(storey, savedStorey, `storeys[${i}]`) : []
    }),
    ...saved.storeys
      .filter(({ slug }) => !slugs.includes(slug))
      .map(({ name, elevation, rooms }) =>
        onlySaved(`${name}, in storeys`, { name, elevation, rooms: rooms.map(asInFile) })
      )
  ]
}
