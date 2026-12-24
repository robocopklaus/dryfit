import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, livingRoom } from '../../../scripts/sample-data.ts'
import { boxesOf, type Conflict, type Fixture, type Piece, type Product, type Room } from '../index.ts'

const products: Product[] = [
  { name: 'Island', width: 800, depth: 600, height: 1000, clearance: { back: 300, sides: 500 } },
  { name: 'Long island', width: 2400, depth: 600, height: 1000, clearance: { sides: 500 } },
  { name: 'Bed', width: 1200, depth: 2000, height: 500, clearance: { eitherSide: 600 } },
  { name: 'Sofa bed', width: 1200, depth: 1000, height: 1000, clearance: { sides: 200, eitherSide: 600 } },
  { name: 'Table', width: 450, depth: 450, height: 550 },
  { name: 'Chair', width: 450, depth: 450, height: 900, canStandInClearance: true }
]

/** A Piece of the Product along the Room's edge 0, on the Floor. */
const piece = (product: string, offset: number, distance: number, turn = 0): Piece => ({
  product,
  edge: 0,
  offset,
  distance,
  turn,
  elevation: 0
})

/** What each of the Pieces runs into or blocks, and what its Clearances do, in the Room. */
const conflictsOfPieces = (room: Room, ...pieces: Piece[]): Conflict[][] =>
  boxesOf(room, { name: 'Test', pieces }, products).map(({ conflicts }) => conflicts)

const emptyLivingRoom: Room = { ...livingRoom, openings: [], fixtures: [] }
const emptyStudy: Room = { ...atticStudy, openings: [], fixtures: [] }

/** The Island's back and its two sides, each with the turn that points it at edge 0, which runs along y 0. */
const places = [
  {
    turn: 0,
    /** Half the width of the Clearance there, and how far it reaches from the Island's centre. */
    halfWidth: 400,
    reach: 300 + 300,
    outOfFootprint: 'clearanceBehindReachesOutOfFootprint',
    aboveCeiling: 'clearanceBehindReachesAboveCeiling'
  },
  ...[90, 270].map(
    turn =>
      ({
        turn,
        halfWidth: 300,
        reach: 400 + 500,
        outOfFootprint: 'clearanceBesideReachesOutOfFootprint',
        aboveCeiling: 'clearanceBesideReachesAboveCeiling'
      }) as const
  )
] as const

/** The back and each side pointing at edge 0, and turned on by an angle that is no multiple of 45°. */
const turnedPlaces = places.flatMap(place => [0, 30].map(slant => ({ ...place, slant, turn: place.turn + slant })))

type TurnedPlace = (typeof turnedPlaces)[number]

/** The Island with its centre at (1750, y), turned so that the place points at edge 0, but for its slant. */
const island = ({ turn }: TurnedPlace, y: number): Piece => piece('Island', 1750 - 400, y - 300, turn)

/** The y of the Island's centre at which its Clearance at the place reaches down to the given y. */
const centreReachingTo = ({ slant, halfWidth, reach }: TurnedPlace, y: number): number => {
  const radians = (slant * Math.PI) / 180
  return y + halfWidth * Math.sin(radians) + reach * Math.cos(radians)
}

/** The Table, its back or front along the far end of the Clearance of the Island at (1750, 2000), as far into it as given. */
const tableIn = ({ slant, turn, reach }: TurnedPlace, shared: number): Piece => {
  const apart = reach - shared + 225
  const radians = (slant * Math.PI) / 180
  return piece('Table', 1750 + apart * Math.sin(radians) - 225, 2000 - apart * Math.cos(radians) - 225, turn)
}

test('another Piece may reach the Tolerance into the Clearance behind a Piece and at each side, and blocks it beyond', () => {
  for (const place of turnedPlaces) {
    assert.deepEqual(conflictsOfPieces(emptyLivingRoom, island(place, 2000), tableIn(place, 4)), [[], []])
    assert.deepEqual(conflictsOfPieces(emptyLivingRoom, island(place, 2000), tableIn(place, 6)), [
      [{ message: 'pieceIsBlockedByPiece', product: 'Table', piece: 1 }],
      []
    ])
  }
})

test('a Fixture may reach the Tolerance into the Clearance behind a Piece and at each side, and blocks it beyond', () => {
  for (const place of turnedPlaces) {
    /** A column as large as the Table, where it would stand. */
    const roomWithColumn = (shared: number): Room => {
      const [box] = boxesOf(emptyLivingRoom, { name: 'Test', pieces: [tableIn(place, shared)] }, products)
      assert.ok(box)
      const column: Fixture = { kind: 'column', outline: box.corners }
      return { ...emptyLivingRoom, fixtures: [column] }
    }
    assert.deepEqual(conflictsOfPieces(roomWithColumn(4), island(place, 2000)), [[]])
    assert.deepEqual(conflictsOfPieces(roomWithColumn(6), island(place, 2000)), [
      [{ message: 'pieceIsBlockedByFixture', kind: 'column', fixture: 0 }]
    ])
  }
})

test('the Clearance behind a Piece and at each side may reach the Tolerance out of the Footprint, and is reported beyond', () => {
  for (const place of turnedPlaces) {
    assert.deepEqual(conflictsOfPieces(emptyLivingRoom, island(place, centreReachingTo(place, -4))), [[]])
    assert.deepEqual(conflictsOfPieces(emptyLivingRoom, island(place, centreReachingTo(place, -6))), [
      [{ message: place.outOfFootprint }]
    ])
  }
})

test('the Clearance behind a Piece and at each side may reach the Tolerance above a sloping Ceiling, and is reported beyond', () => {
  // The slope is 800 mm high at y 0 and rises 1 mm per mm, so 996 mm, then 994 mm, where the 1000 mm high Island's
  // Clearance reaches furthest down it.
  for (const place of turnedPlaces) {
    assert.deepEqual(conflictsOfPieces(emptyStudy, island(place, centreReachingTo(place, 196))), [[]])
    assert.deepEqual(conflictsOfPieces(emptyStudy, island(place, centreReachingTo(place, 194))), [
      [{ message: place.aboveCeiling }]
    ])
  }
})

test('a Piece whose Clearance reaches out of the Footprint at both its sides is reported for them once', () => {
  // The Balcony is 3000 mm wide, 300 mm more than the Island at each side.
  const balcony: Room = { ...coveredBalcony, openings: [], fixtures: [] }
  assert.deepEqual(conflictsOfPieces(balcony, piece('Long island', 300, 0)), [
    [{ message: 'clearanceBesideReachesOutOfFootprint' }]
  ])
})

test('a Piece standing only in the corner between two Clearances blocks neither, and one reaching into both blocks once', () => {
  // Off the corner of the Island at its back and its far side, (2150, 1700): square to it, then across it.
  const centred = piece('Island', 1350, 1700)
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, centred, piece('Table', 2150, 1700 - 450)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, centred, piece('Table', 2325 - 225, 1525 - 225, 45)), [
    [{ message: 'pieceIsBlockedByPiece', product: 'Table', piece: 1 }],
    []
  ])
})

const neitherSideIsFree: Conflict = { message: 'neitherSideIsFree' }

test('a Piece that needs either side free needs only one of them, whichever it is', () => {
  // The Living room's edge 0 is 6000 mm long: a Bed in the corner at each end, then a Table at one side, then the other.
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 0, 0)), [[]])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 4800, 0)), [[]])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 2000, 0), piece('Table', 3300, 0)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 2000, 0), piece('Table', 1450, 0)), [[], []])
})

test('a Piece that needs either side free may lack the Tolerance at one side, and is reported for neither beyond', () => {
  // In the corner at the edge's start, the Table at the Bed's other side.
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 0, 0), piece('Table', 1796, 0)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 0, 0), piece('Table', 1794, 0)), [
    [neitherSideIsFree],
    []
  ])
})

test('a Piece with neither side free is reported for that alone, whatever stands in the way at each', () => {
  // Along x with its centre at (2000, 1300), the slope at one side only 900 mm high at y 100 and a column at the other,
  // both beyond the 200 mm it needs at both sides.
  const column: Fixture = {
    kind: 'column',
    outline: [
      [1900, 2200],
      [2100, 2200],
      [2100, 2400],
      [1900, 2400]
    ]
  }
  assert.deepEqual(conflictsOfPieces({ ...emptyStudy, fixtures: [column] }, piece('Sofa bed', 1400, 800, 90)), [
    [neitherSideIsFree]
  ])
})

test('a Clearance at both sides and a deeper one at either are checked apart from each other', () => {
  const table = piece('Table', 1800, 0)
  // 300 mm from the Wall and from the Table, then 100 mm from the Wall, with the other side free.
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Sofa bed', 300, 0), table), [[neitherSideIsFree], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Sofa bed', 100, 0)), [
    [{ message: 'clearanceBesideReachesOutOfFootprint' }]
  ])
})

test('a Piece that may stand in the Clearance of others blocks none of them', () => {
  // The Chair behind the Island, beside it, and at the only free side of a Bed in the corner.
  const centred = piece('Island', 1350, 1700)
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, centred, piece('Chair', 1500, 1240)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, centred, piece('Chair', 2160, 1700)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Bed', 0, 0), piece('Chair', 1210, 0)), [[], []])
})

test('a Piece that may stand in the Clearance of others is still reported in a Door’s and where it runs into a Piece', () => {
  // The Living room's Door lies in edge 0 from x 3600 to 4500.
  assert.deepEqual(conflictsOfPieces(livingRoom, piece('Chair', 3800, 0)), [
    [{ message: 'pieceBlocksOpening', kind: 'door', opening: 0 }]
  ])
  assert.deepEqual(conflictsOfPieces(emptyLivingRoom, piece('Island', 1350, 1700), piece('Chair', 1500, 1500)), [
    [{ message: 'pieceRunsIntoPiece', product: 'Chair', piece: 1 }],
    [{ message: 'pieceRunsIntoPiece', product: 'Island', piece: 0 }]
  ])
})
