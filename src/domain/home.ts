import { z } from 'zod'
import {
  hasThickOverlapWith,
  inFrameOf,
  isReachingInto,
  pointAlong,
  type Segment,
  segmentsOf,
  stretchWithin
} from '../lib/geometry/index.ts'
import type { Corner } from './footprint.ts'
import { nameSchema, slugOf } from './name.ts'
import { isCoinciding } from './fixture.ts'
import { isCounterpart, type Opening, type WallOpening } from './opening.ts'
import { type Room, roomSchema } from './room.ts'
import { storeySchema, type Storey } from './storey.ts'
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

/** How far in front of an Opening the edge it faces may lie: room for the thickest common wall (ADR 0001). */
const facingReach = 1000

interface FacedEdge {
  room: Room
  edge: number
  segment: Segment
  distance: number
}

/**
 * The edge an Opening in the Wall faces (ADR 0001), if any: of all edges of the Rooms, its own Room's included, the
 * nearest in front of it, at most `facingReach` away. An edge lies in front of it only where it runs against the Wall,
 * turning its outside towards the Opening, and only across the Opening's width less the Tolerance at each side, or less
 * a quarter of a narrower Opening's width, so that a neighbour beginning within the Tolerance of its side is not faced.
 */
const facedEdge = (rooms: Room[], { offset, width }: WallOpening, wall: Segment): FacedEdge | undefined => {
  const toFrame = inFrameOf(wall)
  const margin = Math.min(tolerance, width / 4)
  let nearest: FacedEdge | undefined
  for (const room of rooms)
    for (const [edge, segment] of segmentsOf(room.footprint).entries()) {
      const [[fromAlong, fromAcross], [toAlong, toAcross]] = [toFrame(segment[0]), toFrame(segment[1])]
      if (toAlong >= fromAlong) continue
      const along = stretchWithin(fromAlong, toAlong, offset + margin, offset + width - margin)
      const across = stretchWithin(fromAcross, toAcross, -tolerance, facingReach)
      if (!along || !across) continue
      const [start, end] = [Math.max(along[0], across[0]), Math.min(along[1], across[1])]
      if (start >= end) continue
      const distance = Math.min(...[start, end].map(fraction => fromAcross + (toAcross - fromAcross) * fraction))
      if (!nearest || distance < nearest.distance) nearest = { room, edge, segment, distance }
    }
  return nearest
}

/** The Wall of another of the Rooms that an Opening in the Wall of the Room faces (ADR 0001), if any. */
const facedWallOf = (rooms: Room[], room: Room, opening: WallOpening, wall: Segment): FacedEdge | undefined => {
  const faced = facedEdge(rooms, opening, wall)
  return faced && faced.room !== room && faced.room.edges[faced.edge]?.kind === 'wall' ? faced : undefined
}

/** The Opening in the faced Wall that is the counterpart of the Opening in the Wall, if any. */
const counterpartIn = (
  { room, edge, segment }: FacedEdge,
  opening: WallOpening,
  wall: Segment
): WallOpening | undefined =>
  room.openings.find(
    (other): other is WallOpening =>
      'edge' in other && other.edge === edge && isCounterpart(opening, wall, other, segment)
  )

/**
 * The problem of an Opening in the Wall that faces a Wall of another Room, or undefined when it has none. Lies inside or
 * fits: it lies within the Wall it faces, projected onto either of the two Walls, as the wall built between them would
 * otherwise run through it. Then it has a counterpart in that Wall.
 */
const facedWallIssue = (opening: WallOpening, wall: Segment, faced: FacedEdge): string | undefined => {
  const { segment } = faced
  const sides = [pointAlong(wall, opening.offset), pointAlong(wall, opening.offset + opening.width)]
  const isWithinFacedWallOn = (onto: Segment): boolean => {
    const toFrame = inFrameOf(onto)
    const [alongSides, alongFaced] = [sides, segment].map(points => points.map(point => toFrame(point)[0]))
    return (
      Math.min(...alongSides) >= Math.min(...alongFaced) - tolerance &&
      Math.max(...alongSides) <= Math.max(...alongFaced) + tolerance
    )
  }
  if (!isWithinFacedWallOn(wall) && !isWithinFacedWallOn(segment)) return 'openingsMustLieWithinFacedWall'
  return counterpartIn(faced, opening, wall) ? undefined : 'openingsMustAppearInBothRooms'
}

/** An Opening in a Wall of a Room, with the edge the Wall stands on. */
export interface OpeningInWall {
  room: Room
  opening: WallOpening
  wall: Segment
}

/**
 * The counterpart of an Opening of the Room, with its Room and the edge its Wall stands on: the Opening that is its
 * counterpart in the Wall of another of the Rooms that it faces (ADR 0001), if any. An Opening in the Ceiling has none.
 */
export const counterpartOf = (rooms: Room[], room: Room, opening: Opening): OpeningInWall | undefined => {
  if ('face' in opening) return undefined
  const wall = segmentsOf(room.footprint)[opening.edge]
  const faced = wall && facedWallOf(rooms, room, opening, wall)
  if (!wall || !faced) return undefined
  const other = counterpartIn(faced, opening, wall)
  return other && { room: faced.room, opening: other, wall: faced.segment }
}

/**
 * Reports each Opening in a Wall that faces a Wall of another Room of the Storey, as ADR 0001 defines it, but does not
 * lie within it or has no counterpart there. A Room with issues of its own is left out, as if it were not yet measured.
 */
const checkOpeningsInBothRooms = (rooms: Room[], context: z.core.$RefinementCtx<Room[]>): void => {
  const checked = [...rooms.entries()].filter(([i]) => !context.issues.some(({ path: [at] = [] }) => at === i))
  const checkedRooms = checked.map(([, room]) => room)
  for (const [i, room] of checked) {
    const walls = segmentsOf(room.footprint)
    for (const [j, opening] of room.openings.entries()) {
      if ('face' in opening) continue
      const wall = walls[opening.edge]
      const faced = wall && facedWallOf(checkedRooms, room, opening, wall)
      if (!wall || !faced) continue
      const message = facedWallIssue(opening, wall, faced)
      if (message) context.addIssue({ code: 'custom', path: [i, 'openings', j], message })
    }
  }
}

/** A Storey with its Rooms, before any of them is saved. */
const wholeStoreySchema = storeySchema.omit({ id: true }).extend({
  rooms: withUniqueNames(roomSchema)
    .superRefine(checkFootprintsApart, { when: isList })
    .superRefine(checkOpeningsInBothRooms, { when: isList })
})

type WholeStorey = z.infer<typeof wholeStoreySchema>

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
 * A Home with all its Storeys and their Rooms, before any of them is saved. Its Rooms still accept an id, as
 * `roomSchema` transforms and so cannot omit it: a caller that saves them anew drops it.
 */
export const wholeHomeSchema = homeSchema.omit({ id: true }).extend({
  storeys: withUniqueNames(wholeStoreySchema).superRefine(checkAcrossStoreys, { when: isList })
})

export type WholeHome = z.infer<typeof wholeHomeSchema>
