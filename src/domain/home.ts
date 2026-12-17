import { z } from 'zod'
import { isReachingInto } from '../lib/geometry/index.ts'
import { isCoinciding } from './fixture.ts'
import { productSchema, type SavedProduct } from './furnishing.ts'
import { nameSchema, slugOf } from './name.ts'
import { isPrefix, type Room } from './room.ts'
import { isList, type Storey, type WholeStorey, wholeStoreySchema, withUniqueNames } from './storey.ts'
import { tolerance } from './tolerance.ts'

export const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  /** The Ground level, in millimetres above the Home's reference level; a Home without one has no ground shown. */
  groundLevel: z.int32().optional()
})

/** A saved Home with its Products and Storeys. */
export interface Home extends z.infer<typeof homeSchema> {
  id: string
  slug: string
  products: SavedProduct[]
  storeys: Storey[]
}

/** For each Storey, the index of each Room with issues of its own, undefined for its Rooms as a whole. */
type RoomsWithIssues = unknown[][]

/**
 * Reports each Stair without a counterpart on a neighbouring Storey: one at the nearest elevation above or below its
 * own, as ADR 0001 defines it. A Room with issues of its own is left out, and a Stair is left unchecked while a Room
 * of a neighbouring Storey has issues of its own, as its counterpart may lie there.
 */
const checkStairsOnBothStoreys = (
  storeys: WholeStorey[],
  roomsWithIssues: RoomsWithIssues,
  context: z.core.$RefinementCtx<WholeStorey[]>
): void => {
  const elevations = storeys.map(({ elevation }) => elevation)
  for (const [k, { elevation, rooms }] of storeys.entries()) {
    const nearestElevations = [
      Math.max(...elevations.filter(other => other < elevation)),
      Math.min(...elevations.filter(other => other > elevation))
    ]
    const neighbours = [...storeys.entries()].filter(([, other]) => nearestElevations.includes(other.elevation))
    if (neighbours.some(([neighbour]) => (roomsWithIssues[neighbour] ?? []).length > 0)) continue
    const counterparts = neighbours.flatMap(([, other]) => other.rooms.flatMap(({ fixtures }) => fixtures))
    const ownRoomsWithIssues = roomsWithIssues[k] ?? []
    if (ownRoomsWithIssues.includes(undefined)) continue
    for (const [i, { fixtures }] of rooms.entries()) {
      if (ownRoomsWithIssues.includes(i)) continue
      for (const [j, { kind, outline }] of fixtures.entries())
        if (
          kind === 'stair' &&
          !counterparts.some(other => other.kind === 'stair' && isCoinciding(outline, other.outline))
        )
          context.addIssue({
            code: 'custom',
            path: [k, 'rooms', i, 'fixtures', j],
            message: 'stairsMustAppearOnBothStoreys'
          })
    }
  }
}

/**
 * No overlap: reports each Room that reaches into a Room of a Storey above, as ADR 0001 defines it, once at its
 * Ceiling: every Storey at a higher elevation counts, and at the same elevation every earlier Storey. A pair of Rooms
 * of which either has issues of its own is left unchecked.
 */
const checkRoomsNotOverlappingInSpace = (
  storeys: WholeStorey[],
  roomsWithIssues: RoomsWithIssues,
  context: z.core.$RefinementCtx<WholeStorey[]>
): void => {
  // For each Storey, its Rooms without issues of their own with their indices.
  const checkedRooms = storeys.map(({ rooms }, k): [number, Room][] => {
    const withIssues = roomsWithIssues[k] ?? []
    return withIssues.includes(undefined) ? [] : [...rooms.entries()].filter(([i]) => !withIssues.includes(i))
  })
  for (const [k, { elevation }] of storeys.entries()) {
    const above = [...storeys.entries()].filter(
      ([m, other]) => other.elevation > elevation || (other.elevation === elevation && m < k)
    )
    for (const [i, { footprint, ceiling }] of checkedRooms[k] ?? [])
      if (
        above.some(([m, other]) =>
          (checkedRooms[m] ?? []).some(([, upper]) =>
            isReachingInto(footprint, ceiling, other.elevation - elevation, upper.footprint, tolerance)
          )
        )
      )
        context.addIssue({ code: 'custom', path: [k, 'rooms', i, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' })
  }
}

/**
 * Checks the Rooms of different Storeys against each other. While a Storey lacks a usable elevation, which Storeys
 * neighbour or lie above which cannot be told, so nothing is checked. The issues of each Room are taken before any of
 * these checks reports, so one check's issue does not leave a Room unchecked by another.
 */
const checkAcrossStoreys = (storeys: WholeStorey[], context: z.core.$RefinementCtx<WholeStorey[]>): void => {
  const isElevationUsable = (k: number): boolean =>
    !context.issues.some(({ path: [at, field] = [] }) => at === k && (field === undefined || field === 'elevation'))
  if (!storeys.every((_, k) => isElevationUsable(k))) return
  const roomsWithIssues = storeys.map((_, k) =>
    context.issues.flatMap(({ path = [] }): unknown[] => (path[0] === k && path[1] === 'rooms' ? [path[2]] : []))
  )
  checkStairsOnBothStoreys(storeys, roomsWithIssues, context)
  checkRoomsNotOverlappingInSpace(storeys, roomsWithIssues, context)
}

/**
 * Reports each Piece naming no Product of its Home. It runs even on a Home with shape issues, so every issue is reported
 * at once, reading only what they leave readable: a Room with a shape issue is left out, as Zod leaves it without a
 * value, and while the Name of a Product is unusable, which Products the Home holds cannot be told, so nothing is
 * checked.
 */
const checkPiecesNameExistingProducts = (home: WholeHome, context: z.core.$RefinementCtx<WholeHome>): void => {
  const shapeIssues = context.issues.filter(({ code }) => code !== 'custom' && code !== 'unrecognized_keys')
  /** Whether no shape issue lies on the value at the path, or on one containing it. */
  const isReadable = (...path: PropertyKey[]): boolean => !shapeIssues.some(({ path: at = [] }) => isPrefix(at, path))
  /** Whether no shape issue lies inside the value at the path either. */
  const isWhole = (...path: PropertyKey[]): boolean =>
    isReadable(...path) && !shapeIssues.some(({ path: at = [] }) => isPrefix(path, at))
  const products = isReadable('products') ? (home.products ?? []) : undefined
  if (!products?.every((_, i) => isReadable('products', i, 'name'))) return
  const slugs = new Set(products.map(({ name }) => slugOf(name)))
  for (const [k, storey] of isReadable('storeys') ? home.storeys.entries() : [])
    for (const [i, room] of isReadable('storeys', k, 'rooms') ? storey.rooms.entries() : [])
      if (isWhole('storeys', k, 'rooms', i))
        for (const [f, { pieces }] of (room.furnishings ?? []).entries())
          for (const [p, { product }] of pieces.entries())
            if (!slugs.has(slugOf(product)))
              context.addIssue({
                code: 'custom',
                path: ['storeys', k, 'rooms', i, 'furnishings', f, 'pieces', p, 'product'],
                message: 'piecesMustReferenceExistingProduct'
              })
}

/**
 * A Home with all its Storeys and their Rooms, before any of them is saved. Its Rooms still accept an id, as
 * `roomSchema` transforms and so cannot omit it: a caller that saves them anew drops it.
 */
export const wholeHomeSchema = homeSchema
  .omit({ id: true })
  .extend({
    products: withUniqueNames(productSchema).optional(),
    storeys: withUniqueNames(wholeStoreySchema).superRefine(checkAcrossStoreys, { when: isList })
  })
  // It runs on any input, reading only what is shaped.
  .superRefine(checkPiecesNameExistingProducts, { when: () => true })

export type WholeHome = z.infer<typeof wholeHomeSchema>
