/**
 * The Clearance of a Door or a Passage as the brute-force reference sees it, worked out from `GLOSSARY.md` apart from the
 * domain layer: over each point of its Opening's width, it reaches as far into the Room as the deeper of the 600 mm in
 * front and a Leaf's arc, so one outline holds all of it.
 */
import type { RoomGeometry, WallOpening } from '../src/domain/index.ts'
import type { Point } from './reference-geometry.ts'

const depth = 600
/** The longest side of the outline along an arc: on one of 600 mm or more, it runs less than 0.1 mm inside it. */
const arcStep = 20

/** The arc about the origin from straight ahead, `radius` deep, to where it is `depth` deep; none for a shorter Leaf. */
const arcBeyondDepth = (radius: number): Point[] => {
  if (radius <= depth) return []
  const angle = Math.acos(depth / radius)
  const count = Math.ceil((angle * radius) / arcStep)
  return Array.from({ length: count + 1 }, (_, i): Point => {
    const turned = (i * angle) / count
    return [radius * Math.sin(turned), radius * Math.cos(turned)]
  })
}

/** How wide the Leaves are that turn into the Room on the Opening's near and far side, 0 where none does. */
const leafWidthsOf = (opening: WallOpening): [near: number, far: number] => {
  if (opening.kind !== 'door' || opening.leaf.kind === 'sliding' || opening.leaf.swing === 'out') return [0, 0]
  const { width, leaf } = opening
  if (leaf.kind === 'double') return [leaf.split, width - leaf.split]
  return leaf.hinge === 'right' ? [width, 0] : [0, width]
}

/** The outline of the Clearance seen from above, counterclockwise. */
export const clearanceOutlineOf = ({ footprint }: RoomGeometry, opening: WallOpening): Point[] => {
  const [ax, ay] = footprint[opening.edge] ?? [0, 0]
  const [bx, by] = footprint[(opening.edge + 1) % footprint.length] ?? [0, 0]
  const length = Math.hypot(bx - ax, by - ay)
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length]
  const { offset, width } = opening
  const [near, far] = leafWidthsOf(opening)
  const outline: Point[] = [
    [0, 0],
    [width, 0],
    ...(far > depth
      ? arcBeyondDepth(far).map(([along, into]): Point => [width - along, into])
      : [[width, depth] as Point]),
    ...(near > depth ? arcBeyondDepth(near).toReversed() : [[0, depth] as Point])
  ]
  return outline.map(([along, into]) => [
    ax + (offset + along) * ux - into * uy,
    ay + (offset + along) * uy + into * ux
  ])
}
