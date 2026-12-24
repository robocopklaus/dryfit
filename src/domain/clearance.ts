import { fromFrameOf, type Point, segmentLength, segmentsOf, signedArea } from '../lib/geometry/index.ts'
import { bottomOf, heightsOf, type LeafFromAbove, leavesFromAbove, type Opening, type WallOpening } from './opening.ts'
import type { BoxInPlace, Solid } from './piece.ts'
import type { Product } from './product.ts'
import type { RoomGeometry } from './room.ts'

interface DoorOrPassage {
  kind: 'door' | 'passage'
}

interface WindowSwingingIn {
  kind: 'window'
  swing: 'in'
}

/** An Opening that has a Clearance: a Door, a Passage or a Window in a Wall that swings in. */
type OpeningWithClearance = WallOpening & (DoorOrPassage | WindowSwingingIn)

export const hasClearance = (opening: Opening): opening is OpeningWithClearance =>
  'edge' in opening && (opening.kind !== 'window' || opening.swing === 'in')

/** How far a Clearance reaches into the Room in front of its Opening, a choice ADR 0001 gives the reason for. */
const depthInFront = 600

/** How far outside a Leaf's arc the polygon that stands for it may lie, in millimetres. */
const arcDeviation = 1

/**
 * The quarter circle a Leaf swings through, as a polygon around its arc: each side touches the arc, so the polygon
 * leaves out none of the swing and the criterion never accepts what it should report.
 */
const swingOf = ({ hinge, open, closed }: LeafFromAbove): Point[] => {
  const radius = segmentLength([hinge, open])
  const [[hx, hy], [ox, oy], [cx, cy]] = [hinge, open, closed]
  const count = Math.ceil(Math.PI / 4 / Math.acos(radius / (radius + arcDeviation)))
  const halfStep = Math.PI / 4 / count
  const corners = Array.from({ length: count }, (_, i): Point => {
    const angle = (2 * i + 1) * halfStep
    const [cos, sin] = [Math.cos(angle) / Math.cos(halfStep), Math.sin(angle) / Math.cos(halfStep)]
    return [hx + cos * (cx - hx) + sin * (ox - hx), hy + cos * (cy - hy) + sin * (oy - hy)]
  })
  return [hinge, closed, ...corners, open]
}

/**
 * The Clearance of the Opening of the Room seen from above, as polygons that may overlap: the space in front of it, and
 * where each Leaf of a Door swings into the Room; how far a Window's Leaves swing is not modelled. All polygons run
 * counterclockwise, as two running opposite ways would cancel out where they overlap. An Opening in no Wall, or in one
 * of no length, which its Room's schema rejects, has none.
 */
const clearanceOfOpening = (room: RoomGeometry, opening: OpeningWithClearance): Point[][] => {
  const wall = segmentsOf(room.footprint)[opening.edge]
  if (!wall || segmentLength(wall) === 0) return []
  const [near, far] = [opening.offset, opening.offset + opening.width]
  const inFront = (
    [
      [near, 0],
      [far, 0],
      [far, -depthInFront],
      [near, -depthInFront]
    ] satisfies Point[]
  ).map(fromFrameOf(wall))
  const isSwingingIn = opening.kind === 'door' && opening.leaf.kind !== 'sliding' && opening.leaf.swing === 'in'
  const swings = isSwingingIn ? leavesFromAbove(room, opening).map(swingOf) : []
  return [inFront, ...swings.map(swing => (signedArea(swing) < 0 ? swing.toReversed() : swing))]
}

/**
 * The space an Opening's Clearance takes up: under a Window's sloping top up to its higher side across the whole width,
 * so it errs on the side of reporting.
 */
export const solidOfOpeningClearance = (room: RoomGeometry, opening: OpeningWithClearance): Solid => ({
  outlines: clearanceOfOpening(room, opening),
  bottom: bottomOf(opening),
  top: bottomOf(opening) + Math.max(...heightsOf(opening)),
  isUnderCeiling: false
})

/** Which edges of a box each depth of a Clearance lies at, counted as its corners are, from its back. */
const edgesAt: Record<keyof NonNullable<Product['clearance']>, number[]> = {
  front: [2],
  back: [0],
  sides: [1, 3],
  eitherSide: [1, 3]
}

/**
 * The Clearance the Piece in the box needs at the place, as a box for each edge it lies at, as wide as that edge, so
 * without the corner between two; none where its Product gives no depth there. Its span of heights and whether the
 * Ceiling cuts it are the Piece's, but it carries no `cutFaces`, as nothing draws it.
 */
export const clearancesOfPiece = (
  { product, corners, bottom, top }: BoxInPlace,
  place: keyof typeof edgesAt
): BoxInPlace[] => {
  const depth = product.clearance?.[place]
  if (!depth) return []
  return segmentsOf(corners)
    .filter((_, edge) => edgesAt[place].includes(edge))
    .map(side => {
      const width = segmentLength(side)
      const outline: Point[] = [
        [width, 0],
        [0, 0],
        [0, depth],
        [width, depth]
      ]
      return { product, corners: outline.map(fromFrameOf(side)), bottom, top }
    })
}
