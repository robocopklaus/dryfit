// A brute-force reference for the criterion that a Piece does not overlap a Fixture of its Room or another Piece of its
// Furnishing (ADR 0001), run with `node scripts/reference-piece-overlap.ts [count]` on `count` Rooms from
// `generateRooms`, 20000 by default. In each valid Room with a Fixture it places a generated box, turned by a random
// angle half the time, against a random Fixture, and a second box against the first. Each box comes from a random
// direction until it touches what it is placed against, then moves on by a few millimetres; or its height is set a few
// millimetres into the other's, and it moves on by a few millimetres or deeper. That height is a Beam's lower edge, a
// Plinth's upper edge, the Ceiling over a column, chimney or Stair, or the first box's top. The reference applies the
// criterion directly: it looks for a disc wider than the Tolerance seen from above over which the shared space is more
// than the Tolerance high all over, its centre every 0.5 mm across where the two overlap seen from above, each one
// checked against both outlines and, under the Ceiling, against the space's height around it. It compares that with
// `conflictsOf`, counts where they agree and where the reference flips between 4 and 6 mm (within 1 mm of the
// boundary), and prints every other case they disagree on.
import {
  boxesOf,
  conflictsOf,
  type Piece,
  type PieceBox,
  type Product,
  type RoomGeometry,
  roomSchema
} from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'
import {
  centreOf,
  distanceToBoundary,
  isInside,
  planeOf,
  type Point,
  type Point3,
  toPoint
} from './reference-geometry.ts'

/** What a box is placed against: its outline seen from above, its bottom and its top over a point. */
interface Solid {
  outline: Point[]
  bottom: number
  topAt: (point: Point) => number
  /** Whether its top is level, so the shared space's height needs checking only once. */
  isTopLevel: boolean
}

/** The Ceiling's height over a point: of the highest face it lies under, or none under open sky. */
const ceilingOver =
  (ceiling: Point3[][]) =>
  (point: Point): number => {
    const heights = ceiling.filter(face => isInside(point, face.map(toPoint))).map(face => planeOf(face)(point))
    return heights.length > 0 ? Math.max(...heights) : Infinity
  }

/** The polygon clipped to the inside of the convex one, by Sutherland and Hodgman. */
const clipped = (polygon: Point[], convex: Point[]): Point[] => {
  const area = convex.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = convex[(i + 1) % convex.length] ?? [x, y]
    return sum + x * nextY - nextX * y
  }, 0)
  const side = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number =>
    Math.sign(area) * ((bx - ax) * (y - ay) - (by - ay) * (x - ax))
  return convex.reduce((kept, a, i) => {
    const b = convex[(i + 1) % convex.length] ?? a
    return kept.flatMap((point, j) => {
      const previous = kept.at(j - 1) ?? point
      const [isIn, isPreviousIn] = [side(a, b, point) >= 0, side(a, b, previous) >= 0]
      const t = side(a, b, previous) / (side(a, b, previous) - side(a, b, point))
      const crossing: Point = [previous[0] + t * (point[0] - previous[0]), previous[1] + t * (point[1] - previous[1])]
      if (isIn) return isPreviousIn ? [point] : [crossing, point]
      return isPreviousIn ? [crossing] : []
    })
  }, polygon)
}

/** Points of a disc around its centre: the centre and three rings of 24. */
const discAround = ([x, y]: Point, radius: number): Point[] => [
  [x, y],
  ...[radius / 3, (2 * radius) / 3, radius].flatMap(ring =>
    Array.from({ length: 24 }, (_, k): Point => {
      const angle = (k * Math.PI) / 12
      return [x + ring * Math.cos(angle), y + ring * Math.sin(angle)]
    })
  )
]

/**
 * Whether the space the box shares with the solid is more than the tolerance high all over a disc wider than the
 * tolerance seen from above: a disc inside both outlines over which the shared space's top lies more than the tolerance
 * above its bottom, which is level.
 */
const isSharingThickly = (box: PieceBox, solid: Solid, tolerance: number): boolean => {
  const radius = tolerance / 2
  const bottom = Math.max(box.bottom, solid.bottom)
  const topAt = (point: Point): number => Math.min(box.top, solid.topAt(point))
  const isHighEnough = (centre: Point): boolean =>
    discAround(centre, radius).every(point => topAt(point) - bottom > tolerance)
  if (box.top - bottom <= tolerance) return false
  const shared = clipped(solid.outline, box.corners)
  if (shared.length < 3) return false
  const [xs, ys] = [shared.map(([x]) => x), shared.map(([, y]) => y)]
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5)
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
      const centre: Point = [x, y]
      if (!isInside(centre, box.corners) || !isInside(centre, solid.outline)) continue
      // A centre on the grid stands for those within half a step of it, so one exactly a radius from an outline counts.
      if (distanceToBoundary(centre, box.corners) < radius || distanceToBoundary(centre, solid.outline) < radius)
        continue
      if (solid.isTopLevel) return topAt(centre) - bottom > tolerance
      if (isHighEnough(centre)) return true
    }
  return false
}

/** Which way the path from p through q turns at r: 1 left, −1 right, 0 straight on. */
const turnAt = ([px, py]: Point, [qx, qy]: Point, [rx, ry]: Point): number =>
  Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px))

/** Whether two segments cross. */
const isCrossing = ([a, b]: [Point, Point], [c, d]: [Point, Point]): boolean =>
  turnAt(a, b, c) * turnAt(a, b, d) < 0 && turnAt(c, d, a) * turnAt(c, d, b) < 0

const edgesOf = (polygon: Point[]): [Point, Point][] =>
  polygon.map((a, i) => [a, polygon[(i + 1) % polygon.length] ?? a])

/** Whether two polygons overlap seen from above, however little. */
const isOverlapping = (polygon: Point[], other: Point[]): boolean =>
  polygon.some(point => isInside(point, other)) ||
  other.some(point => isInside(point, polygon)) ||
  edgesOf(polygon).some(edge => edgesOf(other).some(otherEdge => isCrossing(edge, otherEdge)))

const random = randomFrom(13)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))
/** Mostly a few millimetres either side of the boundary, else far. */
const nearBoundary = (): number => (random() < 0.8 ? integer(0, 120) / 10 : integer(0, 400))

/**
 * The Piece of the Product moved, seen from above, from a random direction against the outline until it touches, then
 * on by `depth`. Moving it along its edge changes its offset, and across its edge its distance.
 */
const placedAgainst = (room: RoomGeometry, piece: Piece, product: Product, outline: Point[], depth: number): Piece => {
  const [[ax, ay] = [0, 0], [bx, by] = [0, 0]] = room.footprint
  const length = Math.hypot(bx - ax, by - ay)
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length]
  const [box] = boxesOf(room, { name: 'Unplaced', pieces: [piece] }, [product])
  if (!box) return piece
  const [from, to] = [centreOf(box.corners), centreOf(outline)]
  const angle = random() * 2 * Math.PI
  const moved = (along: number): Piece => {
    const [dx, dy] = [to[0] + along * Math.cos(angle) - from[0], to[1] + along * Math.sin(angle) - from[1]]
    return { ...piece, offset: piece.offset + dx * ux + dy * uy, distance: piece.distance - (dx * uy - dy * ux) }
  }
  const cornersAt = (along: number): Point[] =>
    boxesOf(room, { name: 'Moved', pieces: [moved(along)] }, [product])[0]?.corners ?? []
  let [touching, apart] = [0, 5000]
  for (let k = 0; k < 50; k++) {
    const middle = (touching + apart) / 2
    if (isOverlapping(cornersAt(middle), outline)) touching = middle
    else apart = middle
  }
  return moved(apart - depth)
}

const rooms = generateRooms(Number(process.argv[2] ?? 20000), 3)
  .filter(hasValidShape)
  .filter(room => roomSchema.safeParse(room).success && room.fixtures.length > 0)
const counts = { checked: 0, turned: 0, reported: 0, agree: 0, withinBoundary: 0, disagree: 0 }

/** Counts how the domain's verdict and the reference's compare, printing every case they disagree on. */
const compare = (isDomainOverlapping: boolean, box: PieceBox, solid: Solid, isTurned: boolean, details: object) => {
  const isReferenceOverlapping = isSharingThickly(box, solid, 5)
  counts.checked++
  if (isTurned) counts.turned++
  if (isDomainOverlapping) counts.reported++
  if (isDomainOverlapping === isReferenceOverlapping) counts.agree++
  else if (isSharingThickly(box, solid, 4) !== isSharingThickly(box, solid, 6)) counts.withinBoundary++
  else {
    counts.disagree++
    console.log(JSON.stringify({ isDomainOverlapping, box, ...details }))
  }
}

for (const room of rooms) {
  const ceilingAt = ceilingOver(room.ceiling)
  const fixtureIndex = integer(0, room.fixtures.length - 1)
  const fixture = room.fixtures[fixtureIndex]
  if (!fixture) continue
  const product: Product = {
    name: 'Box',
    width: integer(100, 1200),
    depth: integer(100, 800),
    height: integer(100, 1500)
  }
  const turn = random() < 0.5 ? 0 : random() * 360
  const isThroughHeight = random() < 0.5
  // Set a few millimetres into the Fixture's height, its outline then crossed deeply, or well into its height.
  const into = nearBoundary()
  const fixtureTop =
    fixture.kind === 'plinth' ? fixture.upperEdge : Math.min(...fixture.outline.map(corner => ceilingAt(corner)))
  const elevation = !isThroughHeight
    ? fixture.kind === 'beam'
      ? Math.max(0, fixture.lowerEdge + integer(50, 300) - product.height)
      : integer(0, 300)
    : fixture.kind === 'beam'
      ? Math.max(0, fixture.lowerEdge + into - product.height)
      : Number.isFinite(fixtureTop)
        ? Math.max(0, fixtureTop - into)
        : integer(0, 300)
  const unplaced: Piece = { product: 'Box', edge: 0, offset: 0, distance: 0, turn, elevation }
  const piece = placedAgainst(
    room,
    unplaced,
    product,
    fixture.outline,
    isThroughHeight && random() < 0.5 ? integer(50, 400) : nearBoundary()
  )
  const [box] = boxesOf(room, { name: 'Placed', pieces: [piece] }, [product])
  if (!box) continue
  const isDomainOverlapping = (conflictsOf(room, { name: 'Placed', pieces: [piece] }, [product])[0] ?? []).some(
    conflict => conflict.message === 'pieceRunsIntoFixture' && conflict.fixture === fixtureIndex
  )
  const fixtureSolid: Solid =
    fixture.kind === 'plinth'
      ? { outline: fixture.outline, bottom: 0, topAt: () => fixture.upperEdge, isTopLevel: true }
      : {
          outline: fixture.outline,
          bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
          topAt: ceilingAt,
          isTopLevel: false
        }
  compare(isDomainOverlapping, box, fixtureSolid, turn !== 0, { fixture, ceiling: room.ceiling })

  // A second box against the first, a few millimetres into its outline, or deeply with its bottom a few millimetres
  // below the first's top.
  const other: Product = {
    name: 'Other',
    width: integer(100, 1200),
    depth: integer(100, 800),
    height: integer(100, 1500)
  }
  const otherTurn = random() < 0.5 ? 0 : random() * 360
  const isStacked = random() < 0.5
  const otherUnplaced: Piece = {
    product: 'Other',
    edge: 0,
    offset: 0,
    distance: 0,
    turn: otherTurn,
    elevation: isStacked ? Math.max(0, box.top - nearBoundary()) : box.bottom
  }
  const otherPiece = placedAgainst(
    room,
    otherUnplaced,
    other,
    box.corners,
    isStacked && random() < 0.5 ? integer(50, 400) : nearBoundary()
  )
  const pair = { name: 'Pair', pieces: [piece, otherPiece] }
  const products = [product, other]
  const [, otherBox] = boxesOf(room, pair, products)
  if (!otherBox) continue
  const [conflicts = [], otherConflicts = []] = conflictsOf(room, pair, products)
  const isPairOverlapping = otherConflicts.some(({ message }) => message === 'pieceRunsIntoPiece')
  if (isPairOverlapping !== conflicts.some(({ message }) => message === 'pieceRunsIntoPiece'))
    throw new Error(`A pair reported for one Piece only: ${JSON.stringify(pair)}`)
  compare(
    isPairOverlapping,
    otherBox,
    { outline: box.corners, bottom: box.bottom, topAt: () => box.top, isTopLevel: true },
    otherTurn !== 0 || turn !== 0,
    { other: box }
  )
}
console.log(counts)
