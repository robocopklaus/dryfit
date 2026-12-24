import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner } from '../../../scripts/sample-data.ts'
import { boxesOf, type Conflict, type Piece, type Product, type Room } from '../index.ts'

/** The Product, 1000 mm wide and 600 mm deep, cut to the Ceiling. */
const cutTo = (height: number): Product => ({
  name: 'Cut cabinet',
  width: 1000,
  depth: 600,
  height,
  isCutToCeiling: true
})

/** A Piece of the cut cabinet along the Room's edge 0, unturned and on the Floor unless changed. */
const cutPiece = (changes: Partial<Piece> = {}): Piece => ({
  product: 'Cut cabinet',
  edge: 0,
  offset: 1000,
  distance: 0,
  turn: 0,
  elevation: 0,
  ...changes
})

/** What the one Piece of the cut cabinet of the height runs into or blocks in the Room. */
const conflictsOfCut = (room: Room, height: number, piece: Piece): Conflict[] | undefined =>
  boxesOf(room, { name: 'Test', pieces: [piece] }, [cutTo(height)])[0]?.conflicts

const aboveCeiling: Conflict = { message: 'pieceReachesAboveCeiling' }

test('a cut Piece fits with its underside the Tolerance above the Ceiling at its back and reaches above it beyond', () => {
  // Against the Study's south knee wall, 800 mm high, under the slope, which reaches 1400 mm at its front.
  assert.deepEqual(conflictsOfCut(atticStudy, 200, cutPiece({ elevation: 804 })), [])
  assert.deepEqual(conflictsOfCut(atticStudy, 200, cutPiece({ elevation: 806 })), [aboveCeiling])
})

test('a cut Piece fits with its top the Tolerance above the highest Ceiling over it and reaches above it beyond', () => {
  // The slope reaches 1400 mm at the Piece's front.
  assert.deepEqual(conflictsOfCut(atticStudy, 1404, cutPiece()), [])
  assert.deepEqual(conflictsOfCut(atticStudy, 1406, cutPiece()), [aboveCeiling])
})

/** The Bedroom without its Openings, as the Pieces against its gable would block the Window there. */
const bedroomWithoutOpenings: Room = { ...atticBedroom, openings: [] }

test('a corner of a cut Piece out of the Footprint within the Tolerance, beyond the Ceiling, does not reach its height', () => {
  // Turned by 45°, its centre at (6838, 600), half its extent along x and y 565.685 mm: one corner lies 3.685 mm past the
  // Bedroom's gable at x 7400, whose Ceiling was measured 3 mm short of it, and the slope reaches 2165.685 mm over it.
  const piece = cutPiece({ offset: 2138, distance: 300, turn: 45 })
  assert.deepEqual(conflictsOfCut(bedroomWithoutOpenings, 2170, piece), [])
  assert.deepEqual(conflictsOfCut(bedroomWithoutOpenings, 2172, piece), [aboveCeiling])
})

test('a cut Piece partly under open sky reaches its height there', () => {
  // The Balcony's Ceiling, 2500 mm high, covers it from y −600 on; the Piece runs from y −1500 to −500,
  // clear of the column in the corner and of the Door's Clearance.
  assert.deepEqual(conflictsOfCut(coveredBalcony, 3000, cutPiece({ edge: 3, offset: 500, distance: 200 })), [])
})

/** What each of the Pieces of the cut cabinet of the height and of the shelf, 300 mm high, runs into or blocks in the Room. */
const conflictsOfPieces = (room: Room, height: number, ...pieces: Piece[]): Conflict[][] =>
  boxesOf(room, { name: 'Test', pieces }, [cutTo(height), { name: 'Shelf', width: 400, depth: 200, height: 300 }]).map(
    ({ conflicts }) => conflicts
  )

/** The cut cabinet and the shelf running into each other, the shelf reaching above the Ceiling and the cabinet as given. */
const runningIntoEachOther = (cabinet: Conflict[]): Conflict[][] => [
  [...cabinet, { message: 'pieceRunsIntoPiece', product: 'Shelf', piece: 1 }],
  [aboveCeiling, { message: 'pieceRunsIntoPiece', product: 'Cut cabinet', piece: 0 }]
]

test('a cut Piece may share the Tolerance with another below a level Ceiling and runs into it beyond', () => {
  // Along the Kitchen-diner's west Wall, under its Ceiling's lower face at 2200, the cabinet's box reaching 2300. It
  // reaches that height where it touches the higher face beside it.
  const cabinet = cutPiece({ edge: 3 })
  const shelf = (elevation: number) => cutPiece({ product: 'Shelf', edge: 3, offset: 1200, distance: 100, elevation })
  assert.deepEqual(conflictsOfPieces(kitchenDiner, 2300, cabinet, shelf(2196)), [[], [aboveCeiling]])
  assert.deepEqual(conflictsOfPieces(kitchenDiner, 2300, cabinet, shelf(2194)), runningIntoEachOther([]))
})

/** The shelf in the Study over the cut cabinet, under the slope rising from 1200 at its back to 1400 at its front. */
const shelfUnderSlope = (elevation: number): Piece =>
  cutPiece({ product: 'Shelf', offset: 1200, distance: 400, elevation })

test('a cut Piece may share a strip as wide as the Tolerance with another below the slope and runs into it beyond', () => {
  // The slope lies more than 5 mm above the shelf's underside over the last 4 mm, then 6 mm, of the shelf's depth.
  assert.deepEqual(conflictsOfPieces(atticStudy, 2000, cutPiece(), shelfUnderSlope(1391)), [
    [aboveCeiling],
    [aboveCeiling]
  ])
  assert.deepEqual(
    conflictsOfPieces(atticStudy, 2000, cutPiece(), shelfUnderSlope(1389)),
    runningIntoEachOther([aboveCeiling])
  )
})

test('a Piece above the Ceiling runs into no cut Piece, whose box is cut away there', () => {
  assert.deepEqual(conflictsOfPieces(atticStudy, 2000, cutPiece(), shelfUnderSlope(1500)), [
    [aboveCeiling],
    [aboveCeiling]
  ])
})

/** What a tall cabinet cut to the slope and a shelf above it run into, both ending past the Bedroom's east Wall at x 7400. */
const conflictsPastGable = (past: number): Conflict[][] =>
  boxesOf(
    bedroomWithoutOpenings,
    {
      name: 'Test',
      pieces: [
        cutPiece({ product: 'Tall', offset: 2200 + past }),
        cutPiece({ product: 'Shelf', offset: 2800 + past, distance: 100, elevation: 2200 })
      ]
    },
    [
      { name: 'Tall', width: 1000, depth: 2000, height: 2700, isCutToCeiling: true },
      { name: 'Shelf', width: 400, depth: 200, height: 300 }
    ]
  ).map(({ conflicts }) => conflicts)

test('a cut Piece runs into one above the slope only where both reach more than twice the Tolerance past the Ceiling', () => {
  // The Ceiling ends at x 7397 and counts up to x 7402, so the strip left open is 2 mm wide, then 6 mm.
  const outOfFootprint: Conflict = { message: 'pieceReachesOutOfFootprint' }
  assert.deepEqual(conflictsPastGable(4), [[], [aboveCeiling]])
  assert.deepEqual(conflictsPastGable(8), [
    [outOfFootprint, { message: 'pieceRunsIntoPiece', product: 'Shelf', piece: 1 }],
    [outOfFootprint, aboveCeiling, { message: 'pieceRunsIntoPiece', product: 'Tall', piece: 0 }]
  ])
})

test('two cut Pieces that share a strip across the slanted border of a Ceiling face run into each other', () => {
  // They share x 6908 to 6915. The west face counts up to a slanted line at about x 6910, where rounding must not split the
  // shared space into two strips, each within the Tolerance.
  const room: Room = {
    ...kitchen,
    fixtures: [],
    ceiling: [
      [
        [6000, 0, 2782],
        [6906, 0, 2782],
        [6905, 2800, 2782],
        [6000, 2800, 2782]
      ],
      [
        [6916, 0, 2669],
        [9200, 0, 2669],
        [9200, 906, 2669],
        [6916, 906, 2669]
      ],
      [
        [6916, 906, 2779],
        [9200, 906, 2779],
        [9200, 2800, 2779],
        [6915, 2800, 2779]
      ]
    ]
  }
  const product: Product = { name: 'Wardrobe', width: 600, depth: 2700, height: 3000, isCutToCeiling: true }
  const pieces = [315, 908].map(offset => cutPiece({ product: 'Wardrobe', offset, distance: 20 }))
  const conflicts = boxesOf(room, { name: 'Test', pieces }, [product]).map(box => box.conflicts)
  assert.deepEqual(conflicts, [
    [{ message: 'pieceRunsIntoPiece', product: 'Wardrobe', piece: 1 }],
    [{ message: 'pieceRunsIntoPiece', product: 'Wardrobe', piece: 0 }]
  ])
})

test('a cut Piece that runs into a column is reported, as nothing but the Ceiling cuts it', () => {
  // The Study's column runs from x 2800 to 2920 and from y 1700 to 1860, the cabinet from y 1500 to 2100.
  assert.deepEqual(conflictsOfCut(atticStudy, 2000, cutPiece({ offset: 2400, distance: 1500 })), [
    { message: 'pieceRunsIntoFixture', kind: 'column', fixture: 0 }
  ])
})
