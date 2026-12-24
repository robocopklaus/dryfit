import { fromFrameOf, type Point, segmentLength, segmentsOf, signedArea } from '../lib/geometry/index.ts'
import { type LeafFromAbove, leavesFromAbove, type Opening, type WallOpening } from './opening.ts'
import type { BoxInPlace } from './piece.ts'
import type { RoomGeometry } from './room.ts'

interface DoorOrPassage {
  kind: 'door' | 'passage'
}

interface WindowSwingingIn {
  kind: 'window'
  swing: 'in'
}

/** An Opening that has a Clearance: a Door, a Passage or a Window in a Wall that swings in. */
export type OpeningWithClearance = WallOpening & (DoorOrPassage | WindowSwingingIn)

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
export const clearanceOfOpening = (room: RoomGeometry, opening: OpeningWithClearance): Point[][] => {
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

/** Where a Clearance of a Piece lies, and the index of the box's edge it lies at, counterclockwise from its back. */
const edgesAt = { back: [0], sides: [1, 3], front: [2], eitherSide: [1, 3] } as const

/**
 * The Clearance of the Piece in the box at the place, as a box of its own for each side of the Piece it lies at, as wide
 * as that side, none where its Product gives none there. Its span of heights and whether the Ceiling cuts it are the
 * Piece's, but it carries no `cutFaces`, as nothing draws it.
 */
export const clearancesOfPiece = (
  { product, corners, bottom, top }: BoxInPlace,
  place: keyof typeof edgesAt
): BoxInPlace[] => {
  const depth = product.clearance?.[place]
  if (!depth) return []
  return edgesAt[place].flatMap(edge => {
    const [start, end, opposite] = [corners[edge], corners[(edge + 1) % 4], corners[(edge + 2) % 4]]
    if (!start || !end || !opposite) return []
    const scale = depth / (edge % 2 === 0 ? product.depth : product.width)
    const [dx, dy] = [(end[0] - opposite[0]) * scale, (end[1] - opposite[1]) * scale]
    const moved = ([x, y]: Point): Point => [x + dx, y + dy]
    return [{ product, corners: [end, start, moved(start), moved(end)], bottom, top }]
  })
}
