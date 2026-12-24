// A brute-force reference for a Piece's Distances, run with `node scripts/reference-distance.ts [count] [seed]` on
// `count` Rooms from `generateRooms`, 20000 by default. `seed` is 3 by default; to split the work, start several runs
// with different seeds. It turns each valid Room by a random angle half the time, so rounding has a say, and places four
// Pieces in it: one at random, one along the same edge that reaches a few millimetres beside the first, half the time in
// front of it, and two more at random. For each Piece inside the Footprint and each of its four directions it applies
// the definition directly: along some 200 lines across the Piece's breadth, less the Tolerance at each side, and one
// just either side of every corner, it measures how far the Piece's front lies from where the line next leaves the
// Footprint or enters a Fixture or another Piece, and takes the least. It compares that with the length `distancesOf`
// gives, counts where they agree and where the domain layer gives the length the reference finds with 4 or with 6 mm
// (within 1 mm of the boundary), and prints every other direction they disagree on.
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
import { distanceToRegion, type Point } from './reference-geometry.ts'
import { isSharingThickly, type Solid } from './reference-shared-space.ts'
import { compareVerdicts, newTally, printTallies } from './reference-tally.ts'

/** Where a line running ahead crosses an edge: how far ahead, and how far the edge runs ahead and across. */
interface Crossing {
  ahead: number
  along: number
  across: number
}

/** Where the line that far to the right crosses the outline, the nearest first: it enters and leaves it by turns. */
const crossingsAt = (outline: Point[], right: number): Crossing[] =>
  outline
    .flatMap(([a1, r1], i) => {
      const [a2, r2] = outline[(i + 1) % outline.length] ?? [a1, r1]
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

/** What a Distance is measured between, each outline in the frame of the direction: how far ahead and to the right. */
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
  const room = turned(valid, random() < 0.5 ? 0 : random() * 2 * Math.PI)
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
  // An edge of no length, which the Tolerance allows, gives no box.
  if (boxes.length < furnishing.pieces.length) continue

  for (const [i, box] of boxes.entries()) {
    if (box.corners.some(corner => distanceToRegion(corner, footprint) > 5)) continue
    const edge = furnishing.pieces[i]?.edge ?? 0
    const [[ax, ay], [bx, by]] = [footprint[edge] ?? [0, 0], footprint[(edge + 1) % footprint.length] ?? [0, 0]]
    const length = Math.hypot(bx - ax, by - ay)
    const [ux, uy] = [(bx - ax) / length, (by - ay) / length]
    const solids = solidsOf(room, boxes.toSpliced(i, 1))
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
      /** The way with one tolerance for what the Piece shares its height with or overlaps, and one for all else. */
      const wayWith = (sharedTolerance: number, tolerance: number): number =>
        leastWay(
          {
            box: box.corners.map(toFrame),
            footprint: footprint.map(toFrame),
            others: solids
              .filter(
                solid =>
                  Math.min(box.top, solid.topAt([0, 0])) - Math.max(box.bottom, solid.bottom) > sharedTolerance &&
                  !isSharingThickly(box, solid, sharedTolerance)
              )
              .map(({ outline }) => outline.map(toFrame))
          },
          tolerance
        )
      compareVerdicts(
        counts,
        true,
        // One bound probed at a time, as a case may lie at one alone. Ways up to 1 mm longer than the least count as
        // equally short.
        tolerance => [wayWith(tolerance, 5), wayWith(5, tolerance)].some(way => Math.abs(way - (given ?? 0)) < 1.5),
        () => ({ given, expected: wayWith(5, 5), direction: [dx, dy], piece: i, furnishing, products, room })
      )
    }
  }
}
printTallies({ Distances: counts })
