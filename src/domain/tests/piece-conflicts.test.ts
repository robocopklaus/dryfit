import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner } from '../../../scripts/sample-data.ts'
import {
  bench,
  cabinet,
  readingCorner,
  sampleProducts,
  sideboards,
  sideTables,
  smallTable,
  tightBedroom,
  tightPantry
} from '../../../scripts/sample-furnishings.ts'
import { sampleHome } from '../../../scripts/sample-home.ts'
import {
  boxesOf,
  type Conflict,
  conflictCountOf,
  type Furnishing,
  numberedPiecesOf,
  type Piece,
  type Room
} from '../index.ts'

const [sideboard] = sideboards.pieces
const [balconyBench] = bench.pieces
assert.ok(sideboard && balconyBench)

/** What the one Piece runs into or blocks in the Room. */
const conflictsOfPiece = (room: Room, piece: Piece): Conflict[] | undefined =>
  boxesOf(room, { name: 'Test', pieces: [piece] }, [...sampleProducts, cabinet])[0]?.conflicts

/** Along the Kitchen-diner's edge 0, its top at 2300, between the heights of the Ceiling's two faces. */
const cabinetPiece: Piece = { product: 'Cabinet', edge: 0, offset: 0, distance: 100, turn: 0, elevation: 300 }

const outOfFootprint: Conflict = { message: 'pieceReachesOutOfFootprint' }
const aboveCeiling: Conflict = { message: 'pieceReachesAboveCeiling' }

test('a Piece reaching past a Wall fits within the Tolerance and reaches out of the Footprint beyond it', () => {
  // The Study's edge 0 runs 4200 mm from (0, 0) to (4200, 0), the Sideboard 1200 mm along it.
  assert.deepEqual(conflictsOfPiece(atticStudy, { ...sideboard, offset: 3004 }), [])
  assert.deepEqual(conflictsOfPiece(atticStudy, { ...sideboard, offset: 3006 }), [outOfFootprint])
})

test('a Piece reaching past an Open edge fits within the Tolerance and reaches out of the Footprint beyond it', () => {
  // The Bench along the Balcony's west Open edge from (2500, 0) to (2500, −1500), past its south Open edge from
  // (2500, −1500) to (5500, −1500) by its offset, as both are 1500 mm long, and clear of the column in the corner
  // between, from x 2500 to 2620.
  const alongWest = { ...balconyBench, edge: 3, distance: 130 }
  assert.deepEqual(conflictsOfPiece(coveredBalcony, { ...alongWest, offset: 4 }), [])
  assert.deepEqual(conflictsOfPiece(coveredBalcony, { ...alongWest, offset: 6 }), [outOfFootprint])
})

test('a Piece reaching above a sloping Ceiling face fits within the Tolerance and reaches above the Ceiling beyond it', () => {
  // The Sideboard, 740 mm high, against the Study's knee wall, where the slope is 800 mm high.
  assert.deepEqual(conflictsOfPiece(atticStudy, { ...sideboard, elevation: 64 }), [])
  assert.deepEqual(conflictsOfPiece(atticStudy, { ...sideboard, elevation: 66 }), [aboveCeiling])
})

test('a Piece under the higher face of a Ceiling that steps may reach the Tolerance under the lower one', () => {
  // The Cabinet, its top at 2300, along the Kitchen-diner's edge 0 from (6000, 2800) to (9200, 2800), reaching
  // west past the step at x 6600 from the face at 2500 to the one at 2200 by 600 mm less its offset.
  assert.deepEqual(conflictsOfPiece(kitchenDiner, { ...cabinetPiece, offset: 596 }), [])
  assert.deepEqual(conflictsOfPiece(kitchenDiner, { ...cabinetPiece, offset: 594 }), [aboveCeiling])
})

test('a Piece under open sky reaches no Ceiling however high it hangs', () => {
  assert.deepEqual(conflictsOfPiece(coveredBalcony, { ...balconyBench, elevation: 5000 }), [])
})

test("of the sample Home's Pieces, only the Reading corner's, the Summer seating's, the Small table's Dining table, the Tall cabinets of the Tight pantry, one of the Wardrobes, the second Bed of the Tight bedroom and the Window seat's Armchair do not fit, each overlap reported once per Piece", () => {
  const conflicts = sampleHome.storeys.flatMap(({ rooms }) =>
    rooms.flatMap(room =>
      (room.furnishings ?? []).map(furnishing => [
        room.name,
        furnishing.name,
        boxesOf(room, furnishing, sampleHome.products ?? []).map(box => box.conflicts)
      ])
    )
  )

  assert.deepEqual(conflicts, [
    ['Kitchen', 'Pantry', [[]]],
    [
      'Kitchen',
      'Small table',
      [[{ message: 'clearanceBehindReachesOutOfFootprint' }, { message: 'clearanceBesideReachesOutOfFootprint' }], []]
    ],
    [
      'Kitchen',
      'Tight pantry',
      [
        [{ message: 'pieceIsBlockedByPiece', product: 'Side table', piece: 1 }],
        [],
        [{ message: 'clearanceInFrontReachesOutOfFootprint' }]
      ]
    ],
    ['Balcony', 'Bench', [[]]],
    ['Living room', 'Stove shelf', [[]]],
    [
      'Living room',
      'Summer seating',
      [
        [{ message: 'pieceBlocksOpening', kind: 'door', opening: 0 }],
        [{ message: 'pieceBlocksOpening', kind: 'door', opening: 1 }]
      ]
    ],
    ['Study', 'Sideboards', [[]]],
    [
      'Study',
      'Reading corner',
      [
        [aboveCeiling],
        [
          { message: 'pieceRunsIntoFixture', kind: 'column', fixture: 0 },
          { message: 'pieceRunsIntoPiece', product: 'Side table', piece: 2 }
        ],
        [{ message: 'pieceRunsIntoPiece', product: 'Armchair', piece: 1 }]
      ]
    ],
    ['Study', 'Wardrobes', [[], [aboveCeiling]]],
    ['Bedroom', 'Side tables', [[], [], []]],
    ['Bedroom', 'Tight bedroom', [[], [], [{ message: 'neitherSideIsFree' }], []]],
    ['Bedroom', 'Window seat', [[{ message: 'pieceBlocksOpening', kind: 'window', opening: 0 }], []]]
  ])
})

test('a Furnishing has as many conflicts as its Pieces have together, several of one Piece included, and none when all fit', () => {
  // Its Sideboard has one, its Armchair two and its Side table one.
  assert.equal(conflictCountOf(atticStudy, readingCorner, sampleProducts), 4)
  // Both are its Dining table's, behind and beside it.
  assert.equal(conflictCountOf(kitchen, smallTable, sampleProducts), 2)
  assert.equal(conflictCountOf(atticStudy, sideboards, sampleProducts), 0)
})

const numberedIn = (room: Room, furnishing: Furnishing): number[] =>
  numberedPiecesOf(boxesOf(room, furnishing, sampleProducts))

test('a Piece is told by its number where its Product has several Pieces or a conflict of another Piece names it', () => {
  // The Side table stands in the Clearance of the first Tall cabinet and has no conflict of its own.
  assert.deepEqual(numberedIn(kitchen, tightPantry), [0, 1, 2])
  // The Armchair and the Side table name each other; the Sideboard's conflict names the Ceiling alone.
  assert.deepEqual(numberedIn(atticStudy, readingCorner), [1, 2])
  assert.deepEqual(numberedIn(atticBedroom, sideTables), [0, 1])
  // Neither side of the second Bed is free, which does not name the Side table in the way.
  assert.deepEqual(numberedIn(atticBedroom, tightBedroom), [0, 2])
  assert.deepEqual(numberedIn(atticStudy, sideboards), [])
})
