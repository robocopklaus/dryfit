// A brute-force reference for the criterion that a Piece does not reach above its Room's Ceiling (ADR 0001), run with
// `node scripts/reference-piece-below-ceiling.ts`. It places one generated Piece in each valid Room from
// `generateRooms`, along a random edge, at a random distance, turned by a random angle half the time, its top near the
// lowest Ceiling over its box. It samples the box's top every 1 mm and applies the criterion directly: a point of the
// top is too high when it lies within the Tolerance of some face seen from above and no such face's plane, raised by the
// Tolerance, reaches it. It compares that with `conflictsOf`, counts where they agree and where the reference flips
// between 4 and 6 mm (within 1 mm of the boundary), and prints every other Piece they disagree on, with how far its top
// reaches above the Ceiling at most.
import { boxesOf, conflictsOf, type Furnishing, type PieceBox, type Product, roomSchema } from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'

type Point = [number, number]
type Point3 = [number, number, number]

const distanceToSegment = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number => {
  const [dx, dy] = [bx - ax, by - ay]
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** By the even-odd rule, which a face that does not cross itself shares with any other. */
const isInside = ([px, py]: Point, polygon: Point[]): boolean =>
  polygon.reduce((inside, [xi, yi], i) => {
    const [xj, yj] = polygon.at(i - 1) ?? [xi, yi]
    return yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi ? !inside : inside
  }, false)

const distanceToRegion = (point: Point, polygon: Point[]): number =>
  isInside(point, polygon)
    ? 0
    : Math.min(...polygon.map((a, i) => distanceToSegment(point, a, polygon[(i + 1) % polygon.length] ?? a)))

/** The face's plane by Newell's method through its corners' mean, as ADR 0001's faces are planar within the Tolerance. */
const planeOf = (face: Point3[]): ((point: Point) => number) => {
  const [nx, ny, nz] = face.reduce<Point3>(
    ([sx, sy, sz], [x, y, z], i) => {
      const [nextX, nextY, nextZ] = face[(i + 1) % face.length] ?? [x, y, z]
      return [sx + (y - nextY) * (z + nextZ), sy + (z - nextZ) * (x + nextX), sz + (x - nextX) * (y + nextY)]
    },
    [0, 0, 0]
  )
  const [cx, cy, cz] = face
    .reduce<Point3>(([sx, sy, sz], [x, y, z]) => [sx + x, sy + y, sz + z], [0, 0, 0])
    .map(sum => sum / face.length)
  if (nz === 0) return () => cz ?? 0
  return ([x, y]) => (cz ?? 0) - (nx * (x - (cx ?? 0)) + ny * (y - (cy ?? 0))) / nz
}

/** A face seen from above with its plane and its bounds, which spare most points the distance to it. */
interface Face {
  region: Point[]
  heightAt: (point: Point) => number
  bounds: [number, number, number, number]
}

const faceOf = (corners: Point3[]): Face => {
  const region = corners.map(([x, y]): Point => [x, y])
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

/** The points of the box's top every 1 mm across its width and depth, its edges included. */
const pointsOf = ({ corners: [a, b, , d] }: PieceBox): Point[] => {
  if (!a || !b || !d) return []
  const [width, depth] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1])]
  const [columns, rows] = [Math.ceil(width), Math.ceil(depth)]
  return Array.from({ length: (columns + 1) * (rows + 1) }, (_, k): Point => {
    const [s, t] = [(k % (columns + 1)) / columns, Math.floor(k / (columns + 1)) / rows]
    return [a[0] + s * (b[0] - a[0]) + t * (d[0] - a[0]), a[1] + s * (b[1] - a[1]) + t * (d[1] - a[1])]
  })
}

/** How far the box's top reaches above the Ceiling at most, where some face lies within the tolerance; −∞ under none. */
const excessOf = (box: PieceBox, faces: Face[], tolerance: number): number =>
  pointsOf(box).reduce((excess, point) => {
    const ceiling = ceilingAt(point, faces, tolerance)
    return ceiling === undefined ? excess : Math.max(excess, box.top - ceiling)
  }, -Infinity)

const random = randomFrom(11)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

const rooms = generateRooms(20000, 3)
  .filter(hasValidShape)
  .filter(room => roomSchema.safeParse(room).success && room.ceiling.length > 0)
const counts = { checked: 0, turned: 0, rejected: 0, agree: 0, withinBoundary: 0, disagree: 0 }

for (const room of rooms) {
  const faces = room.ceiling.map(faceOf)
  const edge = integer(0, room.footprint.length - 1)
  const product: Product = { name: 'Box', width: integer(100, 1200), depth: integer(100, 600), height: 1 }
  const turn = random() < 0.5 ? 0 : random() * 360
  const piece = { product: 'Box', edge, offset: integer(0, 3000), distance: integer(0, 2000), turn, elevation: 0 }
  // The box's top near the lowest Ceiling over its corners and centre: mostly within a few millimetres, else far.
  const [atFloor] = boxesOf(room, { name: 'At the Floor', pieces: [piece] }, [product])
  if (!atFloor) continue
  const [sumX, sumY] = atFloor.corners.reduce(([x, y], [cornerX, cornerY]) => [x + cornerX, y + cornerY], [0, 0])
  const heights = [...atFloor.corners, [sumX / 4, sumY / 4] satisfies Point]
    .map(point => ceilingAt(point, faces, 0))
    .filter(height => height !== undefined)
  if (heights.length === 0) continue
  const top = Math.round(Math.min(...heights) + integer(-1, 1) * (random() < 0.8 ? integer(0, 12) : integer(0, 400)))
  const height = Math.min(top, integer(300, 2000))
  if (height <= 0) continue
  const placed: Furnishing = { name: 'Placed', pieces: [{ ...piece, elevation: top - height }] }
  const products = [{ ...product, height }]
  const [box] = boxesOf(room, placed, products)
  if (!box) continue
  const isDomainBelow = !conflictsOf(room, placed, products)[0]?.some(
    ({ message }) => message === 'pieceReachesAboveCeiling'
  )
  const excess = excessOf(box, faces, 5)
  const isReferenceBelow = excess <= 0
  counts.checked++
  if (turn !== 0) counts.turned++
  if (!isDomainBelow) counts.rejected++
  if (isDomainBelow === isReferenceBelow) counts.agree++
  else if (excessOf(box, faces, 4) <= 0 !== excessOf(box, faces, 6) <= 0) counts.withinBoundary++
  else {
    counts.disagree++
    console.log(JSON.stringify({ isDomainBelow, excess, box, ceiling: room.ceiling, footprint: room.footprint }))
  }
}
console.log(counts)
