/**
 * The Clearance of a Door, a Passage or a Window that swings in as the brute-force reference sees it, worked out from
 * `GLOSSARY.md` apart from the domain layer: over each point of its Opening's width, it reaches as far into the Room as
 * the deeper of the 600 mm in front and the arc of a Door's Leaf, so one outline holds all of it.
 */
import type { RoomGeometry, WallOpening } from '../src/domain/index.ts'
import type { Point } from './reference-geometry.ts'
import type { Solid } from './reference-shared-space.ts'

/** A Solid whose top is level, at the height `top`. */
interface LevelSolid extends Solid {
  top: number
}

const depth = 600
/** The longest side of the outline along an arc: on one of 600 mm or more, it runs less than 0.1 mm inside it. */
const arcStep = 20

/**
 * The deep side of the outline about a Leaf's hinge at the origin: its arc from straight ahead, `radius` deep, to where
 * it is `depth` deep, or for a Leaf that reaches no deeper, or none, the corner at `depth`.
 */
const deepSideOf = (radius: number): Point[] => {
  if (radius <= depth) return [[0, depth]]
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
const clearanceOutlineOf = ({ footprint }: RoomGeometry, opening: WallOpening): Point[] => {
  const [ax, ay] = footprint[opening.edge] ?? [0, 0]
  const [bx, by] = footprint[(opening.edge + 1) % footprint.length] ?? [0, 0]
  const length = Math.hypot(bx - ax, by - ay)
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length]
  const { offset, width } = opening
  const [near, far] = leafWidthsOf(opening)
  const outline: Point[] = [
    [0, 0],
    [width, 0],
    ...deepSideOf(far).map(([along, into]): Point => [width - along, into]),
    ...deepSideOf(near).toReversed()
  ]
  return outline.map(([along, into]) => [
    ax + (offset + along) * ux - into * uy,
    ay + (offset + along) * uy + into * ux
  ])
}

/** The space the Clearance takes up: a Window's from its sill to the higher side of its top, any other from the Floor. */
export const clearanceSolidOf = (room: RoomGeometry, opening: WallOpening): LevelSolid => {
  const isWindow = opening.kind === 'window'
  const bottom = isWindow ? opening.sill : 0
  const top = bottom + Math.max(opening.height, isWindow ? (opening.farHeight ?? 0) : 0)
  return { outline: clearanceOutlineOf(room, opening), bottom, top, topAt: () => top, isTopLevel: true }
}

/**
 * The Opening as a Passage, as a Door with any kind of Leaf or as a Window that swings in, its top level or sloping either
 * way, up to 1500 mm wide, as the sample Rooms hold no Passage, no Door with one Leaf hinged on the right that swings in
 * and only one Window that does.
 */
export const variantOf = (opening: WallOpening, integer: (low: number, high: number) => number): WallOpening => {
  const { edge, offset, height } = opening
  const width = integer(300, 1500)
  const swing = integer(0, 3) > 0 ? 'in' : 'out'
  const place = { edge, offset, width, height }
  const choice = integer(0, 6)
  if (choice === 0) return { kind: 'passage', ...place }
  if (choice === 1) return { kind: 'door', ...place, leaf: { kind: 'sliding' } }
  if (choice === 2) return { kind: 'door', ...place, leaf: { kind: 'double', swing, split: integer(1, width - 1) } }
  if (choice >= 5) {
    const window = { kind: 'window', ...place, height: integer(0, 1500), sill: integer(0, 1200), swing: 'in' } as const
    return choice === 5 ? window : { ...window, farHeight: integer(0, 1500) }
  }
  return { kind: 'door', ...place, leaf: { kind: 'hinged', hinge: choice === 3 ? 'left' : 'right', swing } }
}
