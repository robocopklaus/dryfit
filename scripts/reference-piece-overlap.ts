// A brute-force reference for the criterion that a Piece does not overlap a Fixture of its Room, another Piece of its
// Furnishing or the Clearance of a Door or a Passage of its Room (ADR 0001), run with `node
// scripts/reference-piece-overlap.ts [count] [seed]` on `count` Rooms from `generateRooms`, 20000 by default, which
// take several minutes. `seed` is 3 by default; to split the work, start several runs with different seeds. In each
// valid Room with a Fixture it places a generated box, turned by a random angle half the time, against a random
// Fixture, and a second box against the first. Then, in each valid Room with a Door or a Passage, it replaces a random
// one by a `variantOf` it and places a box against its Clearance. Last, in each valid Room with a Ceiling it places a box
// of a Product cut to the Ceiling against a random Clearance, a random Plinth or another box, half the time cut as well,
// its bottom a few millimetres below the Ceiling there or below the other's top, whichever is lower. Each box comes from a
// random direction until it touches what it is placed against, then moves on by a few millimetres; or its height is set a
// few millimetres into the other's, and it moves on by a few millimetres or deeper. That height is a Beam's lower edge, a Plinth's upper
// edge, the Ceiling over a column, chimney or Stair, the first box's top or the Opening's. The reference applies the
// criterion directly: it looks for a disc wider than the Tolerance seen from above over which the shared space is more
// than the Tolerance high all over, its centre every 0.5 mm across where the two overlap seen from above, each one
// checked against both outlines and, under the Ceiling, against the space's height around it. It compares that with
// what `boxesOf` reports, counts where they agree and where the reference flips between 4 and 6 mm (within 1 mm of the
// boundary), and prints every other case they disagree on.
import { boxesOf, type Piece, type PieceBox, type Product, type RoomGeometry, roomSchema } from '../src/domain/index.ts'
import { generateRooms, hasValidShape, randomFrom } from './generate-rooms.ts'
import { clearanceOutlineOf, variantOf } from './reference-clearance.ts'
import { ceilingOver, centreOf, countedCeilingOver, isInside, type Point } from './reference-geometry.ts'
import { isSharingThickly, type Solid } from './reference-shared-space.ts'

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

const seed = Number(process.argv[3] ?? 3)
const random = randomFrom(seed + 10)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))
const randomProduct = (name: string): Product => ({
  name,
  width: integer(100, 1200),
  depth: integer(100, 800),
  height: integer(100, 1500)
})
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

const rooms = generateRooms(Number(process.argv[2] ?? 20000), seed)
  .filter(hasValidShape)
  .filter(room => roomSchema.safeParse(room).success)
type Tally = Record<'checked' | 'turned' | 'reported' | 'agree' | 'withinBoundary' | 'disagree', number>
const newTally = (): Tally => ({ checked: 0, turned: 0, reported: 0, agree: 0, withinBoundary: 0, disagree: 0 })
const [counts, clearanceCounts, cutCounts] = [newTally(), newTally(), newTally()]

/** Counts how the domain's verdict and the reference's compare, printing every case they disagree on. */
const compare = (
  tally: Tally,
  isDomainOverlapping: boolean,
  box: PieceBox,
  solid: Solid,
  isTurned: boolean,
  details: object
) => {
  const isReferenceOverlapping = isSharingThickly(box, solid, 5)
  tally.checked++
  if (isTurned) tally.turned++
  if (isDomainOverlapping) tally.reported++
  if (isDomainOverlapping === isReferenceOverlapping) tally.agree++
  else if (isSharingThickly(box, solid, 4) !== isSharingThickly(box, solid, 6)) tally.withinBoundary++
  else {
    tally.disagree++
    const { cutFaces: _cutFaces, ...shown } = box
    console.log(JSON.stringify({ isDomainOverlapping, box: shown, ...details }))
  }
}

for (const room of rooms) {
  if (room.fixtures.length === 0) continue
  const ceilingHeight = ceilingOver(room.ceiling)
  const fixtureIndex = integer(0, room.fixtures.length - 1)
  const fixture = room.fixtures[fixtureIndex]
  if (!fixture) continue
  const product = randomProduct('Box')
  const turn = random() < 0.5 ? 0 : random() * 360
  const isThroughHeight = random() < 0.5
  // Set a few millimetres into the Fixture's height, its outline then crossed deeply, or well into its height.
  const into = nearBoundary()
  const fixtureTop = fixture.kind === 'plinth' ? fixture.upperEdge : Math.min(...fixture.outline.map(ceilingHeight))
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
  const isDomainOverlapping = box.conflicts.some(
    conflict => conflict.message === 'pieceRunsIntoFixture' && conflict.fixture === fixtureIndex
  )
  const fixtureSolid: Solid =
    fixture.kind === 'plinth'
      ? { outline: fixture.outline, bottom: 0, topAt: () => fixture.upperEdge, isTopLevel: true }
      : {
          outline: fixture.outline,
          bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
          topAt: countedCeilingOver(room.ceiling),
          isTopLevel: false
        }
  compare(counts, isDomainOverlapping, box, fixtureSolid, turn !== 0, { fixture, ceiling: room.ceiling })

  // A second box against the first, a few millimetres into its outline, or deeply with its bottom a few millimetres
  // below the first's top.
  const other = randomProduct('Other')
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
  const [placedBox, otherBox] = boxesOf(room, pair, products)
  if (!placedBox || !otherBox) continue
  const isPairOverlapping = otherBox.conflicts.some(({ message }) => message === 'pieceRunsIntoPiece')
  if (isPairOverlapping !== placedBox.conflicts.some(({ message }) => message === 'pieceRunsIntoPiece'))
    throw new Error(`A pair reported for one Piece only: ${JSON.stringify(pair)}`)
  compare(
    counts,
    isPairOverlapping,
    otherBox,
    { outline: box.corners, bottom: box.bottom, topAt: () => box.top, isTopLevel: true },
    otherTurn !== 0 || turn !== 0,
    { other: box }
  )
}

for (const room of rooms) {
  const openings = room.openings.filter(({ kind }) => kind !== 'window')
  const picked = openings[integer(0, openings.length - 1)]
  if (!picked || 'face' in picked) continue
  const opening = variantOf(picked, integer)
  const product = randomProduct('Box')
  const turn = random() < 0.5 ? 0 : random() * 360
  const isHanging = random() < 0.5
  const elevation = isHanging ? Math.max(0, opening.height - nearBoundary()) : integer(0, 300)
  const outline = clearanceOutlineOf(room, opening)
  const piece = placedAgainst(
    room,
    { product: 'Box', edge: 0, offset: 0, distance: 0, turn, elevation },
    product,
    outline,
    isHanging && random() < 0.5 ? integer(50, 400) : nearBoundary()
  )
  const [box] = boxesOf({ ...room, openings: [opening] }, { name: 'Placed', pieces: [piece] }, [product])
  if (!box) continue
  compare(
    clearanceCounts,
    box.conflicts.some(({ message }) => message === 'pieceBlocksOpening'),
    box,
    { outline, bottom: 0, topAt: () => opening.height, isTopLevel: true },
    turn !== 0,
    { opening, footprint: room.footprint }
  )
}

/** What a cut box is placed against, the only one in the Room, and the other Pieces and Products of the Furnishing. */
interface CutCase {
  solid: Solid
  room: RoomGeometry
  others: Piece[]
  products: Product[]
}

for (const room of rooms) {
  if (room.ceiling.length === 0) continue
  const ceilingHeight = ceilingOver(room.ceiling)
  const emptyRoom: RoomGeometry = { ...room, fixtures: [], openings: [] }
  const cases: CutCase[] = []
  const other: Product = { ...randomProduct('Other'), height: 5000, isCutToCeiling: random() < 0.5 }
  const otherPiece: Piece = {
    product: 'Other',
    edge: 0,
    offset: integer(0, 2500),
    distance: integer(0, 2500),
    turn: random() < 0.5 ? 0 : random() * 360,
    elevation: 0
  }
  const [otherBox] = boxesOf(room, { name: 'Other', pieces: [otherPiece] }, [other])
  if (otherBox)
    cases.push({
      solid: { outline: otherBox.corners, bottom: 0, topAt: () => 5000, isTopLevel: true },
      room: emptyRoom,
      others: [otherPiece],
      products: [other]
    })
  for (const fixture of room.fixtures)
    if (fixture.kind === 'plinth') {
      const { outline, upperEdge } = fixture
      const solid: Solid = { outline, bottom: 0, topAt: () => upperEdge, isTopLevel: true }
      cases.push({ solid, room: { ...emptyRoom, fixtures: [fixture] }, others: [], products: [] })
    }
  for (const picked of room.openings)
    if (picked.kind !== 'window') {
      const opening = variantOf(picked, integer)
      const outline = clearanceOutlineOf(room, opening)
      const solid: Solid = { outline, bottom: 0, topAt: () => opening.height, isTopLevel: true }
      cases.push({ solid, room: { ...emptyRoom, openings: [opening] }, others: [], products: [] })
    }
  const picked = cases[integer(0, cases.length - 1)]
  if (!picked) continue
  const { solid, others, products } = picked
  // The Ceiling over a corner of what the box is placed against, or over its middle.
  const ceilings = [...solid.outline, centreOf(solid.outline)].map(ceilingHeight).filter(Number.isFinite)
  const height = ceilings[integer(0, ceilings.length - 1)]
  if (height === undefined) continue
  const product: Product = { ...randomProduct('Box'), isCutToCeiling: true }
  const turn = random() < 0.5 ? 0 : random() * 360
  const elevation = Math.max(0, Math.min(height, solid.topAt([0, 0], 5)) - nearBoundary())
  const piece = placedAgainst(
    room,
    { product: 'Box', edge: 0, offset: 0, distance: 0, turn, elevation },
    product,
    solid.outline,
    random() < 0.5 ? integer(50, 400) : nearBoundary()
  )
  const [box] = boxesOf(picked.room, { name: 'Cut', pieces: [piece, ...others] }, [product, ...products])
  if (!box) continue
  const isDomainOverlapping = box.conflicts.some(({ message }) =>
    ['pieceRunsIntoPiece', 'pieceRunsIntoFixture', 'pieceBlocksOpening'].includes(message)
  )
  const countedCeilingHeight = countedCeilingOver(room.ceiling)
  const underCeiling: Solid = {
    ...solid,
    topAt: (point, tolerance) => Math.min(solid.topAt(point, tolerance), countedCeilingHeight(point, tolerance)),
    isTopLevel: false
  }
  compare(cutCounts, isDomainOverlapping, box, underCeiling, turn !== 0, { solid, ceiling: room.ceiling })
}
console.log({ fixturesAndPieces: counts, clearances: clearanceCounts, cutPieces: cutCounts })
