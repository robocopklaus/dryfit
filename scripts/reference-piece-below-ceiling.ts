// A brute-force reference for the criterion that a Piece does not reach above its Room's Ceiling (ADR 0001), run with
// `node scripts/reference-piece-below-ceiling.ts [count] [seed]` on `count` Rooms from `generateRooms`, 20000 by default,
// which take several minutes. `seed` is 3 by default; to split the work, start several runs with different seeds. It
// places one generated Piece in each valid Room, along a random edge, at a random distance, turned by a random angle half
// the time, its top near the lowest Ceiling over its box, and then another of a Product cut to the Ceiling, half the time
// hanging with its underside near the lowest Ceiling over it, else standing with its top near the highest. It samples the
// box's top, or a cut one's underside and top, every 1 mm and applies the criterion directly: a point is too high when it
// lies within the Tolerance of some face seen from above and no such face's plane, raised by the Tolerance, reaches it. No
// point of the top may be, or for a cut one no point of the underside, and not every point of the top inside the
// Footprint. It compares that with what `boxesOf` reports, counts where they agree and where the reference flips between
// 4 and 6 mm (within 1 mm of the boundary), and prints every other Piece they disagree on, with how far the reference
// finds it above the Ceiling.
import { boxesOf, type Piece, type PieceBox, type Product, type Room, roomSchema } from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'
import {
  centreOf,
  distanceToRegion,
  isInside,
  planeOf,
  type Point,
  type Point3,
  toPoint
} from './reference-geometry.ts'

/** A face seen from above with its plane and its bounds, which spare most points the distance to it. */
interface Face {
  region: Point[]
  heightAt: (point: Point) => number
  bounds: [number, number, number, number]
}

const faceOf = (corners: Point3[]): Face => {
  const region = corners.map(toPoint)
  const [xs, ys] = [region.map(([x]) => x), region.map(([, y]) => y)]
  return {
    region,
    heightAt: planeOf(corners),
    bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
}

/** The highest plane, raised by the tolerance, among the faces within the tolerance of the point, if any is. */
const ceilingAt = (point: Point, faces: Face[], tolerance: number): number | undefined => {
  const [x, y] = point
  let highest: number | undefined
  for (const { region, heightAt, bounds } of faces) {
    const [left, front, right, back] = bounds
    if (x < left - tolerance || x > right + tolerance || y < front - tolerance || y > back + tolerance) continue
    if (distanceToRegion(point, region) > tolerance) continue
    highest = Math.max(highest ?? -Infinity, heightAt(point) + tolerance)
  }
  return highest
}

/** The points of the box seen from above every `step` mm across its width and depth, its edges included. */
const pointsOf = ({ corners: [a, b, , d] }: PieceBox, step = 1): Point[] => {
  if (!a || !b || !d) return []
  const [width, depth] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1])]
  const [columns, rows] = [Math.ceil(width / step), Math.ceil(depth / step)]
  return Array.from({ length: (columns + 1) * (rows + 1) }, (_, k): Point => {
    const [s, t] = [(k % (columns + 1)) / columns, Math.floor(k / (columns + 1)) / rows]
    return [a[0] + s * (b[0] - a[0]) + t * (d[0] - a[0]), a[1] + s * (b[1] - a[1]) + t * (d[1] - a[1])]
  })
}

/** How far the point at the height lies above the Ceiling, where some face lies within the tolerance; −∞ under none. */
const excessAt = (point: Point, height: number, faces: Face[], tolerance: number): number =>
  height - (ceilingAt(point, faces, tolerance) ?? Infinity)

/**
 * How far the box reaches above the Ceiling: its top at most, or for one cut to the Ceiling its underside at most or, if
 * more, its top at least over the Footprint.
 */
const excessOf = (box: PieceBox, faces: Face[], footprint: Point[], tolerance: number): number => {
  const points = pointsOf(box)
  const highest = (height: number): number =>
    points.reduce((excess, point) => Math.max(excess, excessAt(point, height, faces, tolerance)), -Infinity)
  if (!box.product.isCutToCeiling) return highest(box.top)
  const least = points.reduce(
    (excess, point) =>
      // The cheaper test first, as only a point that lowers the excess need lie over the Footprint.
      excessAt(point, box.top, faces, tolerance) < excess && isInside(point, footprint)
        ? excessAt(point, box.top, faces, tolerance)
        : excess,
    Infinity
  )
  return Math.max(highest(box.bottom), least)
}

const seed = Number(process.argv[3] ?? 3)
const random = randomFrom(seed + 8)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

const rooms = generateRooms(Number(process.argv[2] ?? 20000), seed)
  .filter(hasValidShape)
  .filter(room => roomSchema.safeParse(room).success && room.ceiling.length > 0)
const newTally = () => ({ checked: 0, turned: 0, rejected: 0, agree: 0, withinBoundary: 0, disagree: 0 })
const [counts, cutCounts] = [newTally(), newTally()]

/** The one Piece's box in the Room. */
const boxOf = (room: Room, piece: Piece, product: Product): PieceBox | undefined =>
  boxesOf(room, { name: 'Placed', pieces: [piece] }, [product])[0]

/** Counts how the domain's verdict on the box and the reference's compare, printing a box they disagree on. */
const compare = (tally: typeof counts, room: Room, faces: Face[], box: PieceBox, isTurned: boolean): void => {
  const isDomainBelow = !box.conflicts.some(({ message }) => message === 'pieceReachesAboveCeiling')
  const excess = excessOf(box, faces, room.footprint, 5)
  const isReferenceBelow = excess <= 0
  tally.checked++
  if (isTurned) tally.turned++
  if (!isDomainBelow) tally.rejected++
  if (isDomainBelow === isReferenceBelow) tally.agree++
  else if (excessOf(box, faces, room.footprint, 4) <= 0 !== excessOf(box, faces, room.footprint, 6) <= 0)
    tally.withinBoundary++
  else {
    tally.disagree++
    const { cutFaces: _cutFaces, ...shown } = box
    console.log(JSON.stringify({ isDomainBelow, excess, box: shown, ceiling: room.ceiling, footprint: room.footprint }))
  }
}

/** Mostly within a few millimetres of the height, else far. */
const near = (height: number): number =>
  Math.round(height + integer(-1, 1) * (random() < 0.8 ? integer(0, 12) : integer(0, 400)))

for (const room of rooms) {
  const faces = room.ceiling.map(faceOf)
  /** A generated Piece on the Floor, with its Product and its box. */
  const generated = () => {
    const edge = integer(0, room.footprint.length - 1)
    const product: Product = { name: 'Box', width: integer(100, 1200), depth: integer(100, 600), height: 1 }
    const turn = random() < 0.5 ? 0 : random() * 360
    const piece = { product: 'Box', edge, offset: integer(0, 3000), distance: integer(0, 2000), turn, elevation: 0 }
    return { product, piece, atFloor: boxOf(room, piece, product) }
  }
  /** The heights of the Ceiling over the points, where some face covers them. */
  const heightsOver = (points: Point[]): number[] =>
    points.map(point => ceilingAt(point, faces, 0)).filter(height => height !== undefined)

  const { product, piece, atFloor } = generated()
  if (!atFloor) continue
  const heights = heightsOver([...atFloor.corners, centreOf(atFloor.corners)])
  if (heights.length === 0) continue
  const top = near(Math.min(...heights))
  const height = Math.min(top, integer(300, 2000))
  if (height > 0) {
    const box = boxOf(room, { ...piece, elevation: top - height }, { ...product, height })
    if (box) compare(counts, room, faces, box, piece.turn !== 0)
  }

  const cut = generated()
  if (!cut.atFloor) continue
  const cutHeights = heightsOver(pointsOf(cut.atFloor, 50).filter(point => isInside(point, room.footprint)))
  if (cutHeights.length === 0) continue
  const isHanging = random() < 0.5
  const elevation = isHanging ? Math.max(0, near(Math.min(...cutHeights))) : 0
  const cutHeight = isHanging ? integer(10, 300) : near(Math.max(...cutHeights))
  if (cutHeight <= 0) continue
  const cutBox = boxOf(room, { ...cut.piece, elevation }, { ...cut.product, height: cutHeight, isCutToCeiling: true })
  if (cutBox) compare(cutCounts, room, faces, cutBox, cut.piece.turn !== 0)
}
console.log(JSON.stringify({ tallies: { 'uncut Pieces': counts, 'cut Pieces': cutCounts } }))
