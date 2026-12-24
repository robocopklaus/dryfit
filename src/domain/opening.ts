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
import type { RoomGeometry } from './room.ts'
import { length, millimetres, tolerance, unmeasured } from './tolerance.ts'

/** Into the Room or out of it. */
const swing = z.enum(['in', 'out'])
/**
 * The Wall by its edge index, the Opening's near side measured from the edge's start corner, and whether it is
 * Unmeasured.
 */
const wallOpeningFields = { edge: z.int(), offset: millimetres, width: length, height: length, isMeasured: unmeasured }
const wallOpening = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('door'),
    ...wallOpeningFields,
    leaf: z.discriminatedUnion('kind', [
      // The hinge side is seen from inside the Room.
      z.strictObject({ kind: z.literal('hinged'), hinge: z.enum(['left', 'right']), swing }),
      z.strictObject({ kind: z.literal('sliding') }),
      // Two hinged Leaves, one at each side, meeting where they split: the near Leaf's width.
      z.strictObject({ kind: z.literal('double'), swing, split: length })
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
    // Fixed glazing has no Leaf, so no swing.
    swing: swing.optional()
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

/** Whether the Opening lies in the Wall along the edge with the index, so breaks its line on the Plan. */
export const isInWall = (opening: Opening, edge: number): opening is WallOpening =>
  'edge' in opening && opening.edge === edge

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

/** Whether an Opening in a Wall is a Door whose two Leaves do not meet inside it, leaving its far Leaf empty. */
export const hasEmptyLeaf = (opening: WallOpening): boolean =>
  opening.kind === 'door' && opening.leaf.kind === 'double' && opening.leaf.split >= opening.width

/** How high an Opening in a Wall is above its bottom at its near and its far side, which differ where a Window's top slopes. */
export const heightsOf = (opening: WallOpening): [near: number, far: number] => [
  opening.height,
  (opening.kind === 'window' ? opening.farHeight : undefined) ?? opening.height
]

/** The top of an Opening in the Wall above the edge, from its near to its far side, sloping where a Window's does. */
export const topOf = (opening: WallOpening, edge: Segment): [Point3, Point3] => {
  const { offset, width } = opening
  const [height, farHeight] = heightsOf(opening)
  const bottom = bottomOf(opening)
  return [
    [...pointAlong(edge, offset), bottom + height],
    [...pointAlong(edge, offset + width), bottom + farHeight]
  ]
}

/** A word for each choice an Opening in a Wall makes: its kind, and a Door's Leaf with its hinge side and swing or a Window's swing, which fixed glazing lacks. */
const choicesOf = (opening: WallOpening): string[] => {
  if (opening.kind === 'passage') return ['passage']
  if (opening.kind === 'window') return opening.swing ? ['window', opening.swing] : ['window']
  const { leaf } = opening
  if (leaf.kind === 'hinged') return ['door', 'hinged', leaf.hinge, leaf.swing]
  return leaf.kind === 'double' ? ['door', 'double', leaf.swing] : ['door', 'sliding']
}

/** How the other Room sees a hinge side or a swing: mirrored and reversed. */
const fromOtherSide: Partial<Record<string, string>> = { left: 'right', right: 'left', in: 'out', out: 'in' }

/**
 * The corners of an Opening in the Wall above the edge, projected onto the Wall the frame lies in: how far along it and
 * how high above the Floor, its two bottom corners first, each pair in the order the frame runs. A Door with two Leaves
 * adds the point at its bottom where they meet.
 */
const pointsIn = (opening: WallOpening, edge: Segment, toFrame: (point: Point) => Point): Point[] => {
  const sides = topOf(opening, edge)
    .map(([x, y, height]): Point => [toFrame([x, y])[0], height])
    .toSorted(([a], [b]) => a - b)
  const corners = [...sides.map(([along]): Point => [along, bottomOf(opening)]), ...sides]
  if (opening.kind !== 'door' || opening.leaf.kind !== 'double') return corners
  return [...corners, [toFrame(pointAlong(edge, opening.offset + opening.leaf.split))[0], bottomOf(opening)]]
}

/**
 * Whether the other Opening, in the Wall above the other edge, is the counterpart of the Opening in the Wall above the
 * edge: the same kind with the same kind of Leaf, its hinge side mirrored and its swing reversed, and Coincide: every
 * corner, and where a Door's two Leaves meet, within the Tolerance of the matching one, all projected onto the same one
 * of the two Walls, either one.
 */
export const isCounterpart = (opening: WallOpening, edge: Segment, other: WallOpening, otherEdge: Segment): boolean => {
  const isCoincidentOn = (wall: Segment): boolean => {
    const toFrame = inFrameOf(wall)
    const otherPoints = pointsIn(other, otherEdge, toFrame)
    return pointsIn(opening, edge, toFrame).every(
      (point, i) => segmentLength([point, otherPoints[i] ?? point]) <= tolerance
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
 * Where the Leaves of a hinged Door of the Room lie seen from above, its near one first, or none for any other Opening.
 * The Room lies to the left of its Walls, as its Footprint runs counterclockwise, so seen from inside, facing the Door,
 * the left hand points along the Wall: a Leaf hinged on the left turns on the Door's far side.
 */
export const leavesFromAbove = ({ footprint }: RoomGeometry, opening: Opening): LeafFromAbove[] => {
  if (opening.kind !== 'door' || opening.leaf.kind === 'sliding') return []
  const wall = segmentsOf(footprint)[opening.edge]
  if (!wall) return []
  const { offset, width, leaf } = opening
  const far = offset + width
  // Each Leaf by where it turns and where it closes along the Wall.
  const ends: [number, number][] =
    leaf.kind === 'double'
      ? [
          [offset, offset + leaf.split],
          [far, offset + leaf.split]
        ]
      : [leaf.hinge === 'left' ? [far, offset] : [offset, far]]
  const toPlan = fromFrameOf(wall)
  return ends.map(([hinge, closed]) => {
    const leafWidth = Math.abs(closed - hinge)
    return {
      hinge: toPlan([hinge, 0]),
      open: toPlan([hinge, leaf.swing === 'in' ? -leafWidth : leafWidth]),
      closed: toPlan([closed, 0])
    }
  })
}
