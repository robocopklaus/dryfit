// A brute-force reference for the criterion that a Room does not reach into a Room of a Storey above (ADR 0001), run
// with `node scripts/reference-above-floor.ts`. It places a Room from `generateRooms` on a Storey at elevation 0 and
// another on a Storey above, moved so their Footprints overlap by a strip up to 20 mm wide, at an elevation near the
// lower Ceiling's height there. It samples the strip every 0.5 mm and applies the criterion directly: a point reaches
// into the upper Room when it lies in both Footprints and either no Ceiling face covers it or one that does lies more
// than the Tolerance above the upper Floor; the Room is rejected when a circle as wide as the Tolerance fits among such
// points. It compares that with `wholeHomeSchema`, counts where they agree and where the reference flips between 4 and
// 6 mm (within 1 mm of the boundary), and prints every other pair they disagree on.
import { type Room, roomSchema, wholeHomeSchema } from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'

type Point = [number, number]
type Point3 = [number, number, number]

/** By the even-odd rule, so a face may run either way. */
const isInside = ([px, py]: Point, polygon: Point[]): boolean =>
  polygon.reduce((inside, [xi, yi], i) => {
    const [xj, yj] = polygon.at(i - 1) ?? [xi, yi]
    return yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi ? !inside : inside
  }, false)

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

const toPoint = ([x, y]: Point3): Point => [x, y]

/** The highest Ceiling face above the point among those covering it, or undefined where it is open to the sky. */
const ceilingAt = (point: Point, faces: Point3[][]): number | undefined => {
  const heights = faces.filter(face => isInside(point, face.map(toPoint))).map(face => planeOf(face)(point))
  return heights.length > 0 ? Math.max(...heights) : undefined
}

const step = 0.5

/** Whether the lower Room reaches into the upper one by a region a circle wider than the tolerance fits in. */
const isReaching = (lower: Room, upper: Room, elevation: number, tolerance: number): boolean => {
  const corners = [lower.footprint, upper.footprint]
  const [left, right] = [
    Math.max(...corners.map(f => Math.min(...f.map(([x]) => x)))),
    Math.min(...corners.map(f => Math.max(...f.map(([x]) => x))))
  ]
  const [front, back] = [
    Math.max(...corners.map(f => Math.min(...f.map(([, y]) => y)))),
    Math.min(...corners.map(f => Math.max(...f.map(([, y]) => y))))
  ]
  if (left >= right || front >= back) return false
  const [columns, rows] = [Math.ceil((right - left) / step), Math.ceil((back - front) / step)]
  const reaching = new Uint8Array(columns * rows)
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const point: Point = [left + (i + 0.5) * step, front + (j + 0.5) * step]
      if (!isInside(point, lower.footprint) || !isInside(point, upper.footprint)) continue
      const height = ceilingAt(point, lower.ceiling)
      if (height === undefined || height > elevation + tolerance) reaching[i * rows + j] = 1
    }
  const radius = tolerance / 2 / step
  const offsets: Point[] = []
  for (let di = -Math.ceil(radius); di <= Math.ceil(radius); di++)
    for (let dj = -Math.ceil(radius); dj <= Math.ceil(radius); dj++)
      if (Math.hypot(di, dj) <= radius) offsets.push([di, dj])
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++)
      if (
        reaching[i * rows + j] &&
        offsets.every(([di, dj]) => {
          const [ci, cj] = [i + di, j + dj]
          return ci >= 0 && ci < columns && cj >= 0 && cj < rows && reaching[ci * rows + cj] === 1
        })
      )
        return true
  return false
}

const random = randomFrom(11)
const uniform = (low: number, high: number): number => low + random() * (high - low)

/** The Room moved by the offset. */
const movedBy = (room: Room, [dx, dy]: Point): Room => ({
  ...room,
  footprint: room.footprint.map(([x, y]): Point => [x + dx, y + dy]),
  ceiling: room.ceiling.map(face => face.map(([x, y, height]): Point3 => [x + dx, y + dy, height])),
  openings: room.openings.map(opening =>
    'face' in opening ? { ...opening, corners: opening.corners.map(([x, y]): Point => [x + dx, y + dy]) } : opening
  ),
  fixtures: room.fixtures.map(fixture => ({
    ...fixture,
    outline: fixture.outline.map(([x, y]): Point => [x + dx, y + dy])
  }))
})

const rooms = generateRooms(3000, 3)
  .filter(hasValidShape)
  // Without Stairs, which would need counterparts.
  .map(room => ({ ...room, fixtures: room.fixtures.filter(({ kind }) => kind !== 'stair') }))
  .filter(room => roomSchema.safeParse(room).success)

/** The least and the greatest coordinate of the Footprint's corners along the axis, 0 for x and 1 for y. */
const bounds = (room: Room, axis: number): Point => [
  Math.min(...room.footprint.map(corner => corner[axis] ?? 0)),
  Math.max(...room.footprint.map(corner => corner[axis] ?? 0))
]

/** The upper Room moved so its Footprint overlaps the lower one's by a strip up to 20 mm wide across one side. */
const placedOver = (lower: Room, upper: Room): Room => {
  const axis = random() < 0.5 ? 0 : 1
  const [[lowerMin, lowerMax], [upperMin, upperMax]] = [bounds(lower, axis), bounds(upper, axis)]
  const width = uniform(0, 20)
  const across = random() < 0.5 ? lowerMax - width - upperMin : lowerMin + width - upperMax
  const [[otherMin, otherMax], [upperOtherMin, upperOtherMax]] = [bounds(lower, 1 - axis), bounds(upper, 1 - axis)]
  const along = uniform(otherMin - (upperOtherMax - upperOtherMin) + 100, otherMax - 100) - upperOtherMin
  return movedBy(upper, axis === 0 ? [Math.round(across), Math.round(along)] : [Math.round(along), Math.round(across)])
}

const counts = { pairs: 0, skipped: 0, rejected: 0, agree: 0, withinBoundary: 0 }
for (let n = 0; n < 1500; n++) {
  const [lower, upperRoom] = [rooms[Math.floor(random() * rooms.length)], rooms[Math.floor(random() * rooms.length)]]
  if (!lower || !upperRoom) continue
  const upper = placedOver(lower, upperRoom)
  // An elevation near the lower Ceiling's height somewhere in the overlap, so the boundary runs through it.
  const [ux, uy] = upper.footprint[Math.floor(random() * upper.footprint.length)] ?? [0, 0]
  const nearest = lower.footprint.reduce<Point>(
    (best, corner) =>
      Math.hypot(corner[0] - ux, corner[1] - uy) < Math.hypot(best[0] - ux, best[1] - uy) ? corner : best,
    [Infinity, Infinity]
  )
  const height =
    ceilingAt([(ux + nearest[0]) / 2, (uy + nearest[1]) / 2], lower.ceiling) ??
    Math.max(...lower.ceiling.flat().map(([, , z]) => z))
  const elevation = Math.round(height + uniform(-20, 20))
  if (elevation <= 0) continue
  const home = {
    name: 'Reference',
    storeys: [
      { name: 'Lower', elevation: 0, rooms: [lower] },
      { name: 'Upper', elevation, rooms: [upper] }
    ]
  }
  const issues = wholeHomeSchema.safeParse(home).error?.issues ?? []
  const isDomainRejecting = issues.some(({ message }) => message === 'ceilingMustLieBelowRoomsAbove')
  if (issues.some(({ message }) => message !== 'ceilingMustLieBelowRoomsAbove')) {
    counts.skipped++
    continue
  }
  counts.pairs++
  if (isDomainRejecting) counts.rejected++
  if (isDomainRejecting === isReaching(lower, upper, elevation, 5)) counts.agree++
  else if (isReaching(lower, upper, elevation, 4) !== isReaching(lower, upper, elevation, 6)) counts.withinBoundary++
  else console.log(JSON.stringify({ isDomainRejecting, elevation, lower, upper }))
}
console.log(counts)
