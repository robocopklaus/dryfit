// A brute-force reference for how the gaps between Ceiling faces count where a Piece is cut to the Ceiling (ADR 0001),
// run with `node scripts/reference-ceiling-gaps.ts [count] [seed]` on `count` Rooms, 1000 by default, which take about
// 10 seconds; `seed` is 1 by default. `generateRooms` seldom gives a slanted gap, where rounding once split a shared
// space into two parts within the Tolerance (#351). So each Room here has a Ceiling of three level faces with a slanted
// gap up to 15 mm wide between one of them and the other two, and two Pieces cut to the Ceiling that share a strip up to
// 15 mm wide along the gap, their undersides on the Floor or near the height of a face. The reference compares each with
// what `boxesOf` reports as `reference-piece-overlap.ts` does, on those Rooms `roomSchema` accepts.
import { boxesOf, type Piece, type Product, type Room, roomSchema } from '../src/domain/index.ts'
import { randomFrom } from './generate-rooms.ts'
import { countedCeilingOver } from './reference-geometry.ts'
import { compareSharedSpace, type Solid } from './reference-shared-space.ts'
import { newTally, printTallies } from './reference-tally.ts'
import { openEdge } from './sample-data.ts'

const random = randomFrom(Number(process.argv[3] ?? 1))
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

const counts = newTally()
for (let n = 0; n < Number(process.argv[2] ?? 1000); n++) {
  // The gap runs from (from, 0) to (to, 2800), and the other two faces meet at y = split.
  const from = integer(6700, 8500)
  const to = from + integer(-40, 40)
  const gapAt = (y: number): number => from + ((to - from) * y) / 2800
  const [gap, split] = [integer(0, 15), integer(200, 2600)]
  const splitX = Math.round(gapAt(split)) + gap
  const heights = [integer(2500, 2560), integer(2500, 2560), integer(2500, 2560)] as const
  const room: Room = {
    name: 'Room under a gap',
    footprint: [
      [6000, 0],
      [9200, 0],
      [9200, 2800],
      [6000, 2800]
    ],
    // Under a gap wider than twice the Tolerance a Wall would fail its own criterion, and the Room with it.
    edges: [openEdge, openEdge, openEdge, openEdge],
    openings: [],
    fixtures: [],
    ceiling: [
      [
        [6000, 0, heights[0]],
        [from, 0, heights[0]],
        [to, 2800, heights[0]],
        [6000, 2800, heights[0]]
      ],
      [
        [from + gap, 0, heights[1]],
        [9200, 0, heights[1]],
        [9200, split, heights[1]],
        [splitX, split, heights[1]]
      ],
      [
        [splitX, split, heights[2]],
        [9200, split, heights[2]],
        [9200, 2800, heights[2]],
        [to + gap, 2800, heights[2]]
      ]
    ]
  }
  if (!roomSchema.safeParse(room).success) continue
  const product: Product = { name: 'Box', width: 600, depth: integer(100, 300), height: 3000, isCutToCeiling: true }
  const distance = integer(0, 2800 - product.depth)
  const shared = integer(0, 150) / 10
  const middle = gapAt(distance + product.depth / 2) + integer(-20, gap * 10 + 20) / 10 - 6000
  const elevation = random() < 0.5 ? 0 : (heights[integer(0, 2)] ?? 0) - integer(0, 120) / 10
  const pieces = [middle + shared / 2 - product.width, middle - shared / 2].map((offset): Piece => ({
    product: 'Box',
    edge: 0,
    offset,
    distance,
    turn: 0,
    elevation
  }))
  const [box, other] = boxesOf(room, { name: 'Pair', pieces }, [product])
  if (!box || !other) continue
  const solid: Solid = {
    outline: other.corners,
    bottom: other.bottom,
    topAt: countedCeilingOver(room.ceiling),
    isTopLevel: false
  }
  const isDomainOverlapping = box.conflicts.some(({ message }) => message === 'pieceRunsIntoPiece')
  compareSharedSpace(counts, isDomainOverlapping, box, solid, { other: other.corners, ceiling: room.ceiling })
}
printTallies({ 'gaps between Ceiling faces': counts })
