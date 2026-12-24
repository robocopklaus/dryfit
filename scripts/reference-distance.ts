// A brute-force reference for a Piece's Distances, run with `node scripts/reference-distance.ts [count] [seed]` on
// `count` Rooms from `generateRooms`, 20000 by default, which take several minutes. `seed` is 3 by default; to split the
// work, start several runs with different seeds. Half the time it cuts a corner off a valid Room's Footprint, mostly at
// nearly 45°, and half the time it turns the Room by a random angle, so rounding has a say. It places four Pieces in it:
// one at random, one along the same edge whose near end lies up to 10 mm before the first's far end, half the time in
// front of the first, and two more at random. For each Piece and each of its four directions it applies the definition
// directly: along some 200 lines across the Piece's breadth, less the Tolerance at each side, and one just either side of
// every corner, it measures how far the Piece's front lies from where the line next leaves the Footprint or enters a
// Fixture or another Piece, and takes the least. It compares that with the length `distancesOf` gives, counts where they
// agree and where the domain layer gives the length the reference finds with either 4 or 6 mm alone (within 1 mm of the
// boundary), and prints every other direction they disagree on.
import {
  boxesOf,
  distancesOf,
  type Piece,
  type PieceBox,
  type Product,
  type RoomGeometry,
  roomSchema
} from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'
import { directionOf, type Point } from './reference-geometry.ts'
import { isSharingThickly, type Solid } from './reference-shared-space.ts'
import { compareAnswers, newTally, printTallies } from './reference-tally.ts'

/** Where a line running ahead crosses an edge: how far ahead, and how far the edge runs ahead and across. */
interface Crossing {
  ahead: number
  along: number
  across: number
}

/** Where the line that far to the right crosses the polygon, the nearest first: it enters and leaves it by turns. */
const crossingsAt = (polygon: Point[], right: number): Crossing[] =>
  polygon
    .flatMap(([a1, r1], i) => {
      const [a2, r2] = polygon[(i + 1) % polygon.length] ?? [a1, r1]
      return r1 < right === r2 < right
        ? []
        : [
            {
              ahead: a1 + ((a2 - a1) * (right - r1)) / (r2 - r1),
              along: Math.abs(a2 - a1),
              across: Math.abs(r2 - r1)
            }
          ]
    })
    .toSorted((a, b) => a.ahead - b.ahead)

/** What a Distance is measured between, each polygon in the frame of the direction: how far ahead and to the right. */
interface Scene {
  box: Point[]
  footprint: Point[]
  others: Point[][]
}

/** The least way ahead along any line across the box, 0 where the box touches what is nearest or nothing is. */
const leastWay = ({ box, footprint, others }: Scene, tolerance: number): number => {
  const rights = box.map(([, right]) => right)
  const [low, high] = [Math.min(...rights) + tolerance, Math.max(...rights) - tolerance]
  const lines = [
    ...Array.from({ length: 199 }, (_, i) => low + ((high - low) * (i + 1)) / 200),
    ...[low, high, ...[box, footprint, ...others].flat().map(([, right]) => right)].flatMap(right => [
      right - 1e-4,
      right + 1e-4
    ])
  ].filter(right => right > low && right < high)
  const ways = lines.flatMap(right => {
    const own = crossingsAt(box, right).map(({ ahead }) => ahead)
    const [back, front] = [Math.min(...own), Math.max(...own)]
    // It leaves the Footprint at every second crossing, but an edge running more along the line than across it does not
    // count, up to the Tolerance.
    const ends = crossingsAt(footprint, right).filter(
      ({ ahead, along, across }, i) => i % 2 === 1 && ahead >= back && across >= along - tolerance
    )
    // What it enters before the Piece's middle lies beside or behind the Piece, which it may reach into by the Tolerance.
    const entries = others.flatMap(outline =>
      crossingsAt(outline, right).filter(({ ahead }, i) => i % 2 === 0 && ahead >= (back + front) / 2)
    )
    return [...ends, ...entries].map(({ ahead }) => ahead - front)
  })
  const least = Math.min(...ways)
  return least > tolerance && least < Infinity ? least : 0
}

const seed = Number(process.argv[3] ?? 3)
const random = randomFrom(seed + 12)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

/** The Footprint with a corner cut off, half the time so near 45° that the Tolerance decides whether the cut counts. */
const withCutCorner = (footprint: Point[]): Point[] => {
  const i = integer(0, footprint.length - 1)
  const corner = footprint[i]
  const [before, after] = [footprint.at(i - 1), footprint[(i + 1) % footprint.length]]
  if (!corner || !before || !after) return footprint
  const reach = 0.6 * Math.min(...[before, after].map(([x, y]) => Math.hypot(x - corner[0], y - corner[1])))
  const back = reach * (0.3 + 0.4 * random())
  const on = random() < 0.5 ? back + integer(-10, 10) : back * (0.6 + 0.8 * random())
  const towards = ([x, y]: Point, distance: number): Point => {
    const length = Math.hypot(x - corner[0], y - corner[1])
    return [corner[0] + ((x - corner[0]) * distance) / length, corner[1] + ((y - corner[1]) * distance) / length]
  }
  return footprint.toSpliced(i, 1, towards(before, back), towards(after, on))
}

/** The Room turned about the origin, without its Ceiling and its Openings, which bear on no Distance. */
const turned = ({ footprint, fixtures, ...room }: RoomGeometry, angle: number): RoomGeometry => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const turn = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos]
  return {
    ...room,
    footprint: footprint.map(turn),
    fixtures: fixtures.map(fixture => ({ ...fixture, outline: fixture.outline.map(turn) })),
    ceiling: [],
    openings: []
  }
}

/** What a Fixture or another Piece's box takes up; a Ceiling ends none, as a Piece counts with its whole box. */
const solidsOf = ({ fixtures }: RoomGeometry, boxes: PieceBox[]): Solid[] => [
  ...fixtures.map(fixture => ({
    outline: fixture.outline,
    bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
    topAt: () => (fixture.kind === 'plinth' ? fixture.upperEdge : Infinity),
    isTopLevel: true
  })),
  ...boxes.map(({ corners, bottom, top }) => ({ outline: corners, bottom, topAt: () => top, isTopLevel: true }))
]

const rooms = generateRooms(Number(process.argv[2] ?? 20000), seed)
  .filter(hasValidShape)
  .filter(room => roomSchema.safeParse(room).success)
const counts = newTally()

for (const valid of rooms) {
  const cut = random() < 0.5 ? valid : { ...valid, footprint: withCutCorner(valid.footprint) }
  const room = turned(cut, random() < 0.5 ? 0 : random() * 2 * Math.PI)
  const { footprint } = room
  const products = ['First', 'Second', 'Third'].map((name): Product => ({
    name,
    width: integer(40, 900),
    depth: integer(40, 900),
    height: integer(200, 2200)
  }))
  const randomPiece = (product: string): Piece => ({
    product,
    edge: integer(0, footprint.length - 1),
    offset: integer(0, 3000),
    distance: integer(0, 2200),
    turn: random() < 0.4 ? 0 : random() < 0.5 ? 45 * integer(1, 7) : random() * 360,
    elevation: random() < 0.8 ? 0 : integer(0, 2000)
  })
  const [first] = products
  if (!first) continue
  const placed: Piece = { ...randomPiece('First'), turn: random() < 0.7 ? 0 : integer(1, 359) }
  const beside: Piece = {
    ...placed,
    product: 'Second',
    offset: placed.offset + first.width - integer(0, 10),
    distance: placed.distance + (random() < 0.5 ? first.depth + integer(0, 1000) : integer(0, 300))
  }
  const furnishing = { name: 'Generated', pieces: [placed, beside, randomPiece('Second'), randomPiece('Third')] }
  const boxes = boxesOf(room, furnishing, products)

  for (const [i, box] of boxes.entries()) {
    const [ux, uy] = directionOf(footprint, furnishing.pieces[i]?.edge ?? 0)
    const solids = solidsOf(room, boxes.toSpliced(i, 1))
    /** What shares its height with the Piece and does not overlap it, by more than the tolerance. */
    const countedWith = (tolerance: number): Point[][] =>
      solids
        .filter(
          solid =>
            Math.min(box.top, solid.topAt([0, 0])) - Math.max(box.bottom, solid.bottom) > tolerance &&
            !isSharingThickly(box, solid, tolerance)
        )
        .map(({ outline }) => outline)
    const counted = countedWith(5)
    const distances = distancesOf(room, furnishing, products, i)
    for (const [dx, dy] of [
      [ux, uy],
      [-uy, ux],
      [-ux, -uy],
      [uy, -ux]
    ] satisfies Point[]) {
      const toFrame = ([x, y]: Point): Point => [x * dx + y * dy, x * dy - y * dx]
      const given = distances
        .map(({ from, to }) => (to[0] - from[0]) * dx + (to[1] - from[1]) * dy)
        .find(along => along > 1)
      const wayWith = (others: Point[][], tolerance: number): number =>
        leastWay(
          {
            box: box.corners.map(toFrame),
            footprint: footprint.map(toFrame),
            others: others.map(polygon => polygon.map(toFrame))
          },
          tolerance
        )
      // A way up to 1 mm longer than the least counts as equally short, and a line just beside a corner misses the end of
      // a steep edge by a little.
      const isGiven = (way: number): boolean => Math.abs(way - (given ?? 0)) < 1.5
      compareAnswers(
        counts,
        // One bound probed at a time, as a case may lie at one alone.
        tolerance => isGiven(wayWith(counted, tolerance)) || isGiven(wayWith(countedWith(tolerance), 5)),
        () => ({ given, expected: wayWith(counted, 5), direction: [dx, dy], piece: i, furnishing, products, room })
      )
    }
  }
}
printTallies({ Distances: counts })
