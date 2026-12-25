import { z } from 'zod'
import {
  hasThickOverlapWith,
  inFrameOf,
  type Point3,
  pointAlong,
  type Segment,
  segmentsOf,
  stretchWithin
} from '../lib/geometry/index.ts'
import type { Corner } from './footprint.ts'
import { boxesOf, type PieceBox } from './furnishing.ts'
import { readingOf } from './issue.ts'
import { indicesOfRepeatedNames, type Named, nameSchema } from './name.ts'
import { isCounterpart, isInWall, type Opening, type WallOpening } from './opening.ts'
import type { Product } from './product.ts'
import { type Room, roomSchema, type SavedRoom } from './room.ts'
import { type Surface, surfacesOf } from './surface.ts'
import { tolerance } from './tolerance.ts'

export const storeySchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  elevation: z.int32()
})

/** A saved Storey with its Rooms. */
export interface Storey extends z.infer<typeof storeySchema> {
  id: string
  slug: string
  rooms: SavedRoom[]
}

/** The point raised by the elevation. */
const raisedPoint = ([x, y, height]: Point3, elevation: number): Point3 => [x, y, height + elevation]

/** The points raised by the elevation. */
const raised = (points: Point3[], elevation: number): Point3[] => points.map(point => raisedPoint(point, elevation))

/** The surfaces of the Storey's Rooms in the Home's frame, z up from the Home's reference level: raised by its elevation. */
export const surfacesInHome = ({ elevation, rooms }: Storey): Surface[] =>
  rooms.flatMap(surfacesOf).map(({ laidWith, ...surface }) => ({
    ...surface,
    corners: raised(surface.corners, elevation),
    holes: surface.holes.map(hole => raised(hole, elevation)),
    ...(laidWith && {
      laidWith: {
        ...laidWith,
        edge: [raisedPoint(laidWith.edge[0], elevation), raisedPoint(laidWith.edge[1], elevation)]
      }
    })
  }))

/** Whether one of the Rooms has a Furnishing, so they show furnished otherwise than empty. */
export const hasFurnishing = (rooms: Room[]): boolean => rooms.some(({ furnishings = [] }) => furnishings.length > 0)

/**
 * The box of each Piece of each of the Storey's Rooms' first Furnishing, up from its Floor and with its conflicts, as
 * `boxesOf` gives it; none for a Room without a Furnishing. Loading orders a Room's Furnishings by Name, so its first is
 * the one first by Name.
 */
export const boxesOfFirstFurnishings = <TProduct extends Product>(
  { rooms }: Storey,
  products: TProduct[]
): PieceBox<TProduct>[] =>
  rooms.flatMap(room => {
    const [first] = room.furnishings
    return first ? boxesOf(room, first, products) : []
  })

/**
 * The boxes `boxesOfFirstFurnishings` gives for the Storey in the Home's frame, heights up from the Home's reference
 * level: raised by its elevation, as `surfacesInHome` raises its surfaces, with the same conflicts.
 */
export const boxesInHome = <TProduct extends Product>(storey: Storey, products: TProduct[]): PieceBox<TProduct>[] => {
  const { elevation } = storey
  return boxesOfFirstFurnishings(storey, products).map(({ cutFaces, ...box }) => ({
    ...box,
    bottom: box.bottom + elevation,
    top: box.top + elevation,
    ...(cutFaces && {
      cutFaces: cutFaces.map(({ outline, holes }) => ({
        outline: raised(outline, elevation),
        holes: holes.map(hole => raised(hole, elevation))
      }))
    })
  }))
}

export const isList = ({ value }: z.core.ParsePayload): boolean => Array.isArray(value)

/**
 * A list in which no two items share a Name, reporting each item whose Name an earlier one holds. The check runs even
 * when an item has issues of its own, so every issue is reported at once, and skips input that is no list at all.
 */
export const withUniqueNames = <TItem extends z.ZodType<Named>>(item: TItem): z.ZodArray<TItem> =>
  z.array(item).superRefine(
    (items, context) => {
      for (const i of indicesOfRepeatedNames(items))
        context.addIssue({ code: 'custom', path: [i, 'name'], message: 'nameMustBeUnique' })
    },
    { when: isList }
  )

/**
 * No overlap: reports each Room of a Storey whose Footprint overlaps an earlier Room's by more than the Tolerance. It
 * skips a Room whose Footprint has issues, on it, inside it or on the Room itself.
 */
const checkFootprintsApart = (rooms: Room[], context: z.core.$RefinementCtx<Room[]>): void => {
  const { isWhole } = readingOf(context.issues)
  const earlierFootprints: Corner[][] = []
  for (const [i, { footprint }] of rooms.entries()) {
    if (!isWhole(i, 'footprint')) continue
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
    (other): other is WallOpening => isInWall(other, edge) && isCounterpart(opening, wall, other, segment)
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
  const { isWhole } = readingOf(context.issues)
  const checked = [...rooms.entries()].filter(([i]) => isWhole(i))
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
export const wholeStoreySchema = storeySchema.omit({ id: true }).extend({
  rooms: withUniqueNames(roomSchema)
    .superRefine(checkFootprintsApart, { when: isList })
    .superRefine(checkOpeningsInBothRooms, { when: isList })
})

export type WholeStorey = z.infer<typeof wholeStoreySchema>
