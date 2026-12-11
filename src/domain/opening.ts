import { z } from 'zod'
import {
  fromFrameOf,
  inFrameOf,
  isRectangle,
  type Point,
  type Point3,
  pointAlong,
  type Segment,
  segmentLength,
  segmentsOf
} from '../lib/geometry/index.ts'
import { footprintCorner } from './footprint.ts'
import type { Room } from './room.ts'
import { length, millimetres, tolerance } from './tolerance.ts'

/** Into the Room or out of it. */
const swing = z.enum(['in', 'out'])
/** The Wall by its edge index, and the Opening's near side measured from the edge's start corner. */
const wallOpeningFields = { edge: z.int(), offset: millimetres, width: length, height: length }
const wallOpening = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('door'),
    ...wallOpeningFields,
    leaf: z.discriminatedUnion('kind', [
      // The hinge side is seen from inside the Room.
      z.strictObject({ kind: z.literal('hinged'), hinge: z.enum(['left', 'right']), swing }),
      z.strictObject({ kind: z.literal('sliding') })
    ])
  }),
  // A Window's heights are measured from its sill, which may sit at the Floor: its height at its near side and, where
  // its top slopes, its far height at its far side. One of them may be 0, as in a triangular Window.
  z.strictObject({
    kind: z.literal('window'),
    ...wallOpeningFields,
    height: millimetres.nonnegative(),
    farHeight: millimetres.nonnegative().optional(),
    sill: millimetres.nonnegative(),
    swing
  }),
  z.strictObject({ kind: z.literal('passage'), ...wallOpeningFields })
])
/** The Ceiling face by its index, and the Window's rectangle seen from above. */
const roofWindow = z.strictObject({
  kind: z.literal('window'),
  face: z.int(),
  corners: z.array(footprintCorner).length(4)
})
export type WallOpening = z.infer<typeof wallOpening>
export type RoofWindow = z.infer<typeof roofWindow>
export type Opening = WallOpening | RoofWindow

/**
 * An Opening with a face sits in the Ceiling, where only a Window may; every Opening is checked against the shape its
 * place calls for. The shape is picked by hand, since a union would hide the issues of the shape that fits behind a
 * single invalid_union.
 */
export const openingSchema = z.custom<Opening>().superRefine((value: unknown, context) => {
  const isInCeiling = typeof value === 'object' && value !== null && 'face' in value
  for (const issue of (isInCeiling ? roofWindow : wallOpening).safeParse(value).error?.issues ?? [])
    context.addIssue({ ...issue })
})

/** Where an Opening in a Wall starts above the Floor: a Window at its sill, any other at the Floor. */
export const bottomOf = (opening: WallOpening): number => (opening.kind === 'window' ? opening.sill : 0)

/** Whether an Opening in a Wall is a Window whose heights are both 0: only a Window's may be, and only one of them. */
export const isEmptyWindow = (opening: WallOpening): boolean =>
  opening.kind === 'window' && opening.height === 0 && !opening.farHeight

/** The top of an Opening in the Wall above the edge, from its near to its far side, sloping where a Window's does. */
export const topOf = (opening: WallOpening, edge: Segment): [Point3, Point3] => {
  const { offset, width, height } = opening
  const farHeight = (opening.kind === 'window' ? opening.farHeight : undefined) ?? height
  const bottom = bottomOf(opening)
  return [
    [...pointAlong(edge, offset), bottom + height],
    [...pointAlong(edge, offset + width), bottom + farHeight]
  ]
}

/** A word for each choice an Opening in a Wall makes: its kind, and a Door's Leaf with its hinge side and swing or a Window's swing. */
const choicesOf = (opening: WallOpening): string[] => {
  if (opening.kind === 'passage') return ['passage']
  if (opening.kind === 'window') return ['window', opening.swing]
  const { leaf } = opening
  return leaf.kind === 'hinged' ? ['door', 'hinged', leaf.hinge, leaf.swing] : ['door', 'sliding']
}

/** How the other Room sees a hinge side or a swing: mirrored and reversed. */
const fromOtherSide: Partial<Record<string, string>> = { left: 'right', right: 'left', in: 'out', out: 'in' }

/**
 * The corners of an Opening in the Wall above the edge, projected onto the Wall the frame lies in: how far along it and
 * how high above the Floor, its two bottom corners first, each pair in the order the frame runs.
 */
const cornersIn = (opening: WallOpening, edge: Segment, toFrame: (point: Point) => Point): Point[] => {
  const sides = topOf(opening, edge)
    .map(([x, y, height]): Point => [toFrame([x, y])[0], height])
    .toSorted(([a], [b]) => a - b)
  return [...sides.map(([along]): Point => [along, bottomOf(opening)]), ...sides]
}

/**
 * Whether the other Opening, in the Wall above the other edge, is the counterpart of the Opening in the Wall above the
 * edge: the same kind with the same kind of Leaf, its hinge side mirrored and its swing reversed, and Coincide: every
 * corner within the Tolerance of the matching one, all projected onto the same one of the two Walls, either one.
 */
export const isCounterpart = (opening: WallOpening, edge: Segment, other: WallOpening, otherEdge: Segment): boolean => {
  const isCoincidentOn = (wall: Segment): boolean => {
    const toFrame = inFrameOf(wall)
    const otherCorners = cornersIn(other, otherEdge, toFrame)
    return cornersIn(opening, edge, toFrame).every(
      (corner, i) => segmentLength([corner, otherCorners[i] ?? corner]) <= tolerance
    )
  }
  return (
    choicesOf(other).join() ===
      choicesOf(opening)
        .map(word => fromOtherSide[word] ?? word)
        .join() &&
    (isCoincidentOn(edge) || isCoincidentOn(otherEdge))
  )
}

/** Rectangle: whether the Window in the Ceiling is a rectangle seen from above. */
export const isRoofWindowRectangle = ({ corners }: RoofWindow): boolean => isRectangle(corners, tolerance)

/** A hinged Door's Leaf seen from above, standing open at 90°: the end it turns on, its open end and its closed end. */
export interface LeafFromAbove {
  hinge: Point
  open: Point
  closed: Point
}

/**
 * Where the Leaf of a hinged Door of the Room lies seen from above, or undefined for any other Opening. The Room lies to
 * the left of its Walls, as its Footprint runs counterclockwise, so seen from inside, facing the Door, the left hand
 * points along the Wall: a Leaf hinged on the left turns on the Door's far side.
 */
export const leafFromAbove = ({ footprint }: Room, opening: Opening): LeafFromAbove | undefined => {
  if (opening.kind !== 'door' || opening.leaf.kind !== 'hinged') return undefined
  const wall = segmentsOf(footprint)[opening.edge]
  if (!wall) return undefined
  const { offset, width, leaf } = opening
  const [hinge, closed] = leaf.hinge === 'left' ? [offset + width, offset] : [offset, offset + width]
  const toPlan = fromFrameOf(wall)
  return {
    hinge: toPlan([hinge, 0]),
    open: toPlan([hinge, leaf.swing === 'in' ? -width : width]),
    closed: toPlan([closed, 0])
  }
}
