import { type Room, roomSchema } from '../src/domain/index.ts'
import { atticBedroom, atticStudy } from './sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from './sample-data.ts'

/**
 * The sample Rooms `generateRooms` draws from, in order: reordering them changes every generated Room. A value older refs
 * do not know, such as a Finish, joins its Room in `sample-home.ts` instead: here `pnpm diff-run` or `pnpm evidence` against
 * such a ref would see every Room generated from it rejected for an unknown key.
 */
const sampleRooms: Room[] = [kitchen, coveredBalcony, livingRoom, atticStudy, kitchenDiner, atticBedroom]

/** How likely each number or list of a sample Room is to change. */
const changeRate = 0.02

/** mulberry32: a seeded generator of numbers in [0, 1). */
export const randomFrom =
  (seed: number): (() => number) =>
  () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

/**
 * Generates Rooms from the sample Rooms, each number and list changed only now and then so that a fair share is
 * accepted. A number moves within twice the Tolerance or far; a list loses, doubles, reverses or folds back its items.
 */
export const generateRooms = (count: number, seed: number): unknown[] => {
  const random = randomFrom(seed)
  const integer = (limit: number) => Math.round((random() * 2 - 1) * limit)
  const changeList = (items: unknown[]): unknown[] => {
    const i = Math.floor(random() * items.length)
    const choice = random()
    if (choice < 1 / 4) return items.toSpliced(i, 1)
    if (choice < 2 / 4) return items.toSpliced(i, 0, items[i])
    if (choice < 3 / 4) return items.toReversed()
    return [...items, ...items.slice(1, -1).toReversed()]
  }
  const change = (value: unknown): unknown => {
    if (typeof value === 'number') return random() < changeRate ? value + integer(random() < 0.5 ? 10 : 2000) : value
    if (Array.isArray(value)) {
      const items = value.map(change)
      return items.length > 0 && random() < changeRate ? changeList(items) : items
    }
    if (typeof value === 'object' && value !== null)
      return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, change(field)]))
    return value
  }
  return Array.from({ length: count }, () => change(sampleRooms[Math.floor(random() * sampleRooms.length)]))
}

/**
 * Whether `roomSchema` accepts the Room's shape, whatever today's criteria say: then all its issues are custom, and
 * `surfacesOf` must read it.
 */
export const hasValidShape = (room: unknown): room is Room =>
  !roomSchema.safeParse(room).error?.issues.some(({ code }) => code !== 'custom')
