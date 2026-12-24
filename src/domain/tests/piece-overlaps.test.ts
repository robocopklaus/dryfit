import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { kitchen, livingRoom } from '../../../scripts/sample-data.ts'
import { pantry, sampleProducts, stoveShelf } from '../../../scripts/sample-furnishings.ts'
import { boxesOf, type Conflict, type Piece, type Product, type Room } from '../index.ts'

/** As large as the sample Tall cabinet, without its Clearance. */
const cabinet: Product = { name: 'Cabinet', width: 600, depth: 600, height: 2000 }

/** What each of the Pieces runs into in the Room. */
const conflictsOfPieces = (room: Room, ...pieces: Piece[]): Conflict[][] =>
  boxesOf(room, { name: 'Test', pieces }, [...sampleProducts, cabinet]).map(({ conflicts }) => conflicts)

const [tallCabinet] = pantry.pieces
const [shelf] = stoveShelf.pieces
assert.ok(tallCabinet && shelf)

/** A Side table, 450 mm wide and deep and 550 mm high, along the Room's edge 0, unturned and on the Floor. */
const sideTable = (offset: number, distance: number): Piece => ({
  product: 'Side table',
  edge: 0,
  offset,
  distance,
  turn: 0,
  elevation: 0
})

test('a Piece may reach the Tolerance into a column and runs into it beyond', () => {
  // The Study's column runs from x 2800 to 2920 and from y 1700 to 1860, the Side table from y 1500 to 1950.
  assert.deepEqual(conflictsOfPieces(atticStudy, sideTable(2354, 1500)), [[]])
  assert.deepEqual(conflictsOfPieces(atticStudy, sideTable(2356, 1500)), [
    [{ message: 'pieceRunsIntoFixture', kind: 'column', fixture: 0 }]
  ])
})

test('a Piece may reach the Tolerance into a Stair and runs into it beyond', () => {
  // The Living room's Stair runs from x 400 to 1400 and from y 3600 to 4800, the Side table from x 600 to 1050.
  assert.deepEqual(conflictsOfPieces(livingRoom, sideTable(600, 3154)), [[]])
  assert.deepEqual(conflictsOfPieces(livingRoom, sideTable(600, 3156)), [
    [{ message: 'pieceRunsIntoFixture', kind: 'stair', fixture: 1 }]
  ])
})

test('a Piece beneath a Beam may reach the Tolerance above its lower edge and runs into it beyond', () => {
  // The Cabinet where the Pantry's Tall cabinet stands, 2000 mm high, from x 7400 to 8000, beneath the Kitchen's Beam from x 7500 to 7700,
  // whose lower edge is 2200.
  assert.deepEqual(conflictsOfPieces(kitchen, { ...tallCabinet, product: 'Cabinet', elevation: 204 }), [[]])
  assert.deepEqual(conflictsOfPieces(kitchen, { ...tallCabinet, product: 'Cabinet', elevation: 206 }), [
    [{ message: 'pieceRunsIntoFixture', kind: 'beam', fixture: 0 }]
  ])
})

test('a Piece above a Plinth may reach the Tolerance below its upper edge and runs into it beyond', () => {
  // The Stove shelf's Shelf, from x 1850 to 2650 and from y 2400 to 2650, above the Living room's tiled stove from
  // x 1900 to 2600 and from y 2400 to 2900, whose upper edge is 1200.
  assert.deepEqual(conflictsOfPieces(livingRoom, { ...shelf, elevation: 1196 }), [[]])
  assert.deepEqual(conflictsOfPieces(livingRoom, { ...shelf, elevation: 1194 }), [
    [{ message: 'pieceRunsIntoFixture', kind: 'plinth', fixture: 2 }]
  ])
})

test('two turned Pieces may share the Tolerance and run into each other beyond, each reported once', () => {
  // Two Side tables in the Study, both turned by 45°, the second moved along a side's normal by their width, 450 mm,
  // less how far they share.
  const first: Piece = { ...sideTable(1000, 2200), turn: 45 }
  const second = (shared: number): Piece => ({
    ...first,
    offset: first.offset + (450 - shared) * Math.SQRT1_2,
    distance: first.distance + (450 - shared) * Math.SQRT1_2
  })
  assert.deepEqual(conflictsOfPieces(atticStudy, first, second(4)), [[], []])
  assert.deepEqual(conflictsOfPieces(atticStudy, first, second(6)), [
    [{ message: 'pieceRunsIntoPiece', product: 'Side table', piece: 1 }],
    [{ message: 'pieceRunsIntoPiece', product: 'Side table', piece: 0 }]
  ])
})

test('Pieces that run into each other name each other by their index among the Pieces, after one with no box', () => {
  const noProduct: Piece = { ...sideTable(0, 0), product: 'No product' }
  assert.deepEqual(conflictsOfPieces(atticStudy, noProduct, sideTable(1000, 0), sideTable(1100, 0)), [
    [{ message: 'pieceRunsIntoPiece', product: 'Side table', piece: 2 }],
    [{ message: 'pieceRunsIntoPiece', product: 'Side table', piece: 1 }]
  ])
})
