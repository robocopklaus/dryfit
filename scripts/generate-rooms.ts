import { type Room, roomSchema } from '../src/domain/index.ts'
import { atticStudy, coveredBalcony, kitchen, livingRoom } from './sample-data.ts'

const sampleRooms = [kitchen, atticStudy, coveredBalcony, livingRoom]

/** How likely each number or list of a sample Room is to change. */
const changeRate = 0.02

/** mulberry32: a seeded generator of numbers in [0, 1). */
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/**
 * Generates Rooms from the sample Rooms, each number and list changed only now and then so that a fair share is
 * accepted. A number moves within twice the Tolerance or far; a list loses, doubles or reverses its items.
 */
export const generateRooms = (count: number, seed: number): unknown[] => {
  const random = randomFrom(seed)
  const integer = (limit: number) => Math.round((random() * 2 - 1) * limit)
  const changeList = (items: unknown[]): unknown[] => {
    const i = Math.floor(random() * items.length)
    const choice = random()
    if (choice < 1 / 3) return items.toSpliced(i, 1)
    if (choice < 2 / 3) return items.toSpliced(i, 0, items[i])
    return items.toReversed()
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
 * `surfacesOf` must read it. One shape issue is custom too, a Door or Passage in the Ceiling (#94); this generator
 * cannot produce it, as it changes only numbers and lists.
 */
export const hasValidShape = (room: unknown): room is Room =>
  !roomSchema.safeParse(room).error?.issues.some(({ code }) => code !== 'custom')
