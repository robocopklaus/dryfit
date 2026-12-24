import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, livingRoom } from '../../../scripts/sample-data.ts'
import { boxesOf, type Conflict, type Piece, type Product, type Room } from '../index.ts'

/** The Table and the Base cabinet give no Clearance, the Counter one without a depth. */
const products: Product[] = [
  { name: 'Cabinet', width: 600, depth: 600, height: 2000, clearance: { front: 600 } },
  { name: 'Wall cabinet', width: 600, depth: 350, height: 700, clearance: { front: 400 } },
  { name: 'Chest', width: 600, depth: 600, height: 1000, clearance: { front: 600 } },
  { name: 'Fitted chest', width: 600, depth: 600, height: 1000, clearance: { front: 600 }, isCutToCeiling: true },
  { name: 'Table', width: 450, depth: 450, height: 550 },
  { name: 'Base cabinet', width: 600, depth: 600, height: 900 },
  { name: 'Counter', width: 600, depth: 600, height: 900, clearance: {} }
]

/** A Piece of the Product along the Room's edge 0, unturned and on the Floor unless changed. */
const piece = (product: string, offset: number, distance: number, changes: Partial<Piece> = {}): Piece => ({
  product,
  edge: 0,
  offset,
  distance,
  turn: 0,
  elevation: 0,
  ...changes
})

/** What each of the Pieces runs into or blocks, and what its Clearance does, in the Room. */
const conflictsOfPieces = (room: Room, ...pieces: Piece[]): Conflict[][] =>
  boxesOf(room, { name: 'Test', pieces }, products).map(({ conflicts }) => conflicts)

/** Of the Cabinet or the Wall cabinet at index 0 with the Table at index 1 in its Clearance. */
const blockedByTable: Conflict[][] = [[{ message: 'pieceIsBlockedByPiece', product: 'Table', piece: 1 }], []]

/** In the Living room, from x 500 to 1100 and up to y 600, its Clearance from there up to y 1200. */
const cabinet = piece('Cabinet', 500, 0)

test('another Piece may reach the Tolerance into a Clearance from the front and blocks its Piece beyond', () => {
  assert.deepEqual(conflictsOfPieces(livingRoom, cabinet, piece('Table', 575, 1196)), [[], []])
  assert.deepEqual(conflictsOfPieces(livingRoom, cabinet, piece('Table', 575, 1194)), blockedByTable)
})

test('another Piece may reach the Tolerance into a Clearance from the side and blocks its Piece beyond', () => {
  assert.deepEqual(conflictsOfPieces(livingRoom, cabinet, piece('Table', 1096, 700)), [[], []])
  assert.deepEqual(conflictsOfPieces(livingRoom, cabinet, piece('Table', 1094, 700)), blockedByTable)
})

test('a Piece hanging in front of another may reach the Tolerance below its top and blocks it beyond', () => {
  // The Wall cabinet's top at 1500, the Table's underside at 1496, then at 1494.
  const wallCabinet = piece('Wall cabinet', 500, 0, { elevation: 800 })
  const table = (elevation: number) => piece('Table', 575, 400, { elevation })
  assert.deepEqual(conflictsOfPieces(livingRoom, wallCabinet, table(1496)), [[], []])
  assert.deepEqual(conflictsOfPieces(livingRoom, wallCabinet, table(1494)), blockedByTable)
})

test('a Piece in front of a hanging one may reach the Tolerance above its underside and blocks it beyond', () => {
  // The Table is 550 mm high.
  const wallCabinet = (elevation: number) => piece('Wall cabinet', 500, 0, { elevation })
  assert.deepEqual(conflictsOfPieces(livingRoom, wallCabinet(546), piece('Table', 575, 400)), [[], []])
  assert.deepEqual(conflictsOfPieces(livingRoom, wallCabinet(544), piece('Table', 575, 400)), blockedByTable)
})

test('a Clearance may reach the Tolerance into a Stair, which blocks its Piece beyond', () => {
  // The Living room's Stair begins at y 3600, the Clearance ends 1200 mm from the Cabinet's back.
  assert.deepEqual(conflictsOfPieces(livingRoom, piece('Cabinet', 600, 2404)), [[]])
  assert.deepEqual(conflictsOfPieces(livingRoom, piece('Cabinet', 600, 2406)), [
    [{ message: 'pieceIsBlockedByFixture', kind: 'stair', fixture: 1 }]
  ])
})

test('a Clearance may reach the Tolerance through a Wall or over an Open edge and out of the Footprint beyond it', () => {
  // Turned to face edge 0, a Wall of the Living room and an Open edge of the Balcony.
  const outOfFootprint: Conflict = { message: 'clearanceInFrontReachesOutOfFootprint' }
  for (const room of [livingRoom, coveredBalcony]) {
    assert.deepEqual(conflictsOfPieces(room, piece('Cabinet', 200, 596, { turn: 180 })), [[]])
    assert.deepEqual(conflictsOfPieces(room, piece('Cabinet', 200, 594, { turn: 180 })), [[outOfFootprint]])
  }
})

const clearanceAboveCeiling: Conflict = { message: 'clearanceInFrontReachesAboveCeiling' }

/** The chest facing the Study's south knee wall, where the slope is 800 mm high and rises 1 mm per mm away from it. */
const facingKneeWall = (product: string, distance: number, elevation = 0): Piece =>
  piece(product, 1800, distance, { turn: 180, elevation })

test('a Clearance may reach the Tolerance above a sloping Ceiling and reaches above it beyond', () => {
  // The Chest is 1000 mm high, and the slope 996 mm, then 994 mm, at the far end of its Clearance.
  assert.deepEqual(conflictsOfPieces(atticStudy, facingKneeWall('Chest', 796)), [[]])
  assert.deepEqual(conflictsOfPieces(atticStudy, facingKneeWall('Chest', 794)), [[clearanceAboveCeiling]])
})

test('a Clearance cut to the Ceiling may reach the Tolerance above it with its underside only', () => {
  // The slope is 800 mm high at the far end of the Clearance, below the Fitted chest's top at each elevation.
  assert.deepEqual(conflictsOfPieces(atticStudy, facingKneeWall('Fitted chest', 600)), [[]])
  assert.deepEqual(conflictsOfPieces(atticStudy, facingKneeWall('Fitted chest', 600, 804)), [[]])
  assert.deepEqual(conflictsOfPieces(atticStudy, facingKneeWall('Fitted chest', 600, 806)), [[clearanceAboveCeiling]])
})

test('a Piece reaching above the Ceiling along with its Clearance is reported for each', () => {
  // The Cabinet's top at 2506, under the Living room's Ceiling at 2500.
  assert.deepEqual(conflictsOfPieces(livingRoom, { ...cabinet, elevation: 506 }), [
    [{ message: 'pieceReachesAboveCeiling' }, clearanceAboveCeiling]
  ])
})

test('the Clearance of a turned Piece lies in front of it, and another Piece may reach the Tolerance into it', () => {
  // The Cabinet's centre at (3000, 700), its front turned by 30° towards (−sin 30°, cos 30°), the Table's centre in that
  // direction, turned as well, so its back faces the Cabinet's front.
  const turned = piece('Cabinet', 2700, 400, { turn: 30 })
  const table = (shared: number): Piece => {
    const apart = 300 + 600 - shared + 225
    return piece('Table', 3000 - apart / 2 - 225, 700 + apart * Math.cos(Math.PI / 6) - 225, { turn: 30 })
  }
  const emptyRoom: Room = { ...livingRoom, openings: [], fixtures: [] }
  assert.deepEqual(conflictsOfPieces(emptyRoom, turned, table(4)), [[], []])
  assert.deepEqual(conflictsOfPieces(emptyRoom, turned, table(6)), blockedByTable)
})

test('a hanging Piece is not blocked by a deeper one below it', () => {
  const wallCabinet = piece('Wall cabinet', 500, 0, { elevation: 1400 })
  assert.deepEqual(conflictsOfPieces(livingRoom, wallCabinet, piece('Base cabinet', 500, 0)), [[], []])
})

test('two Pieces facing each other may share their Clearances', () => {
  // 900 mm apart, each Clearance 600 mm deep.
  assert.deepEqual(conflictsOfPieces(livingRoom, cabinet, piece('Cabinet', 500, 1500, { turn: 180 })), [[], []])
})

test('a Piece facing a Door may share its Clearance with the Door’s', () => {
  // The Living room's Door lies in edge 0 from x 3600 to 4500, its Leaf swinging up to y 900.
  assert.deepEqual(conflictsOfPieces(livingRoom, piece('Cabinet', 3750, 1000, { turn: 180 })), [[]])
})

test('a Piece of a Product without a Clearance, or with one of no depth anywhere, is blocked by nothing in front of it', () => {
  for (const product of ['Base cabinet', 'Counter'])
    assert.deepEqual(conflictsOfPieces(livingRoom, piece(product, 500, 0), piece('Table', 575, 600)), [[], []])
})
