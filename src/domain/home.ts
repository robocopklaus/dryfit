import { z } from 'zod'
import { hasThickOverlapWith } from '../lib/geometry/index.ts'
import type { Corner } from './footprint.ts'
import { nameSchema, slugOf } from './name.ts'
import { type Room, roomSchema } from './room.ts'
import { storeySchema, type Storey } from './storey.ts'
import type { Surface } from './surfaces.ts'
import { tolerance } from './tolerance.ts'

export const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  /** The Ground level, in millimetres above the Home's reference level; a Home without one has no ground shown. */
  groundLevel: z.int32().optional()
})

/** A saved Home with its Storeys. */
export interface Home extends z.infer<typeof homeSchema> {
  id: string
  slug: string
  storeys: Storey[]
}

const isList = ({ value }: z.core.ParsePayload): boolean => Array.isArray(value)

interface Named {
  name: string
}

/**
 * A list in which no two items share a Name, reporting each item whose Name an earlier one holds. The check runs even
 * when an item has issues of its own, so every issue is reported at once; it skips an item without a usable name, and
 * input that is no list at all.
 */
const withUniqueNames = <TItem extends z.ZodType<Named>>(item: TItem) =>
  z.array(item).superRefine(
    (items, context) => {
      const slugs = new Set<string>()
      for (const [i, value] of items.entries()) {
        const name: unknown = (value as Partial<Named> | null)?.name
        if (typeof name !== 'string') continue
        const slug = slugOf(name)
        if (slugs.has(slug)) context.addIssue({ code: 'custom', path: [i, 'name'], message: 'nameMustBeUnique' })
        slugs.add(slug)
      }
    },
    { when: isList }
  )

/**
 * No overlap: reports each Room of a Storey whose Footprint overlaps an earlier Room's by more than the Tolerance. It
 * skips a Room whose Footprint has issues of its own, and one a shape issue elsewhere left without a value.
 */
const checkFootprintsApart = (rooms: Room[], context: z.core.$RefinementCtx<Room[]>): void => {
  const hasFootprintIssues = (i: number): boolean =>
    context.issues.some(({ path: [at, field] = [] }) => at === i && (field === undefined || field === 'footprint'))
  const earlierFootprints: Corner[][] = []
  for (const [i, room] of rooms.entries()) {
    const { footprint } = room as Partial<Room>
    if (footprint === undefined || hasFootprintIssues(i)) continue
    if (hasThickOverlapWith(footprint, earlierFootprints, tolerance))
      context.addIssue({ code: 'custom', path: [i, 'footprint'], message: 'footprintsMustNotOverlap' })
    earlierFootprints.push(footprint)
  }
}

/**
 * A Home with all its Storeys and their Rooms, before any of them is saved. Its Rooms still accept an id, as
 * `roomSchema` transforms and so cannot omit it: a caller that saves them anew drops it.
 */
export const wholeHomeSchema = homeSchema.omit({ id: true }).extend({
  storeys: withUniqueNames(
    storeySchema.omit({ id: true }).extend({
      rooms: withUniqueNames(roomSchema).superRefine(checkFootprintsApart, { when: isList })
    })
  )
})

export type WholeHome = z.infer<typeof wholeHomeSchema>

/** How far the ground reaches beyond the Home's Rooms on every side, in millimetres. */
const groundMargin = 3000

/**
 * The ground around the Home, none without a Ground level or a Room: a level rectangle at the Ground level reaching
 * beyond every Room, with the Footprint of each Room of a Storey below the Ground level cut out of it.
 */
export const groundOf = ({ groundLevel, storeys }: Home): Surface[] => {
  const corners = storeys.flatMap(({ rooms }) => rooms.flatMap(({ footprint }) => footprint))
  if (groundLevel === undefined || corners.length === 0) return []
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
  const [left, right] = [Math.min(...xs) - groundMargin, Math.max(...xs) + groundMargin]
  const [front, back] = [Math.min(...ys) - groundMargin, Math.max(...ys) + groundMargin]
  return [
    {
      term: 'groundLevel',
      corners: [
        [left, front, groundLevel],
        [right, front, groundLevel],
        [right, back, groundLevel],
        [left, back, groundLevel]
      ],
      holes: storeys
        .filter(({ elevation }) => elevation < groundLevel)
        .flatMap(({ rooms }) => rooms)
        .map(({ footprint }) => footprint.toReversed().map(([x, y]) => [x, y, groundLevel]))
    }
  ]
}
