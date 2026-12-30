import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { kitchen } from '../../../scripts/sample-data.ts'
import { readingCorner, sampleProducts, sideboards } from '../../../scripts/sample-furnishings.ts'
import { boxesOf, type Furnishing, type Piece, type PieceBox, type Product, type Room } from '../index.ts'

/** A Piece's box in place, leaving out which Piece it is and what it runs into or blocks. */
type BoxInPlace = Omit<PieceBox, 'piece' | 'conflicts'>

const [sideboard, armchair, sideTable] = sampleProducts
assert.ok(sideboard && armchair && sideTable)
const [, turnedArmchair, sideTableAtDistance] = readingCorner.pieces
assert.ok(turnedArmchair && sideTableAtDistance)

/**
 * The boxes of the Study's Furnishing without which Piece each is and what they run into or block, their corners rounded
 * to the micrometre, so a turned one can be compared.
 */
const boxesInStudy = (furnishing: Furnishing): BoxInPlace[] =>
  boxesOf(atticStudy, furnishing, sampleProducts).map(({ piece: _piece, conflicts: _conflicts, ...box }) => ({
    ...box,
    corners: box.corners.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])
  }))

/** The box of this one Piece in the Study. */
const boxInStudy = (piece: Piece): BoxInPlace | undefined => boxesInStudy({ name: 'Test', pieces: [piece] })[0]

/** Its box from the corners as listed and from the Floor up by the Product's height. */
const standing = (product: Product, ...corners: PieceBox['corners']): BoxInPlace => ({
  product,
  corners,
  bottom: 0,
  top: product.height
})

test('a Piece against an edge lies along it, from its offset, its back on the edge and its depth in the Room', () => {
  assert.deepEqual(boxesInStudy(sideboards), [standing(sideboard, [600, 0], [1800, 0], [1800, 420], [600, 420])])
})

test('a Piece naming its Product in another case is that Product', () => {
  const pieces = sideboards.pieces.map(piece => ({ ...piece, product: 'SIDEBOARD' }))
  assert.deepEqual(boxesInStudy({ ...sideboards, pieces }), boxesInStudy(sideboards))
})

test('a Piece at a distance from its edge lies that far into the Room', () => {
  assert.deepEqual(
    boxInStudy(sideTableAtDistance),
    standing(sideTable, [1600, 1400], [2050, 1400], [2050, 1850], [1600, 1850])
  )
})

test('a hanging Piece has its underside at its elevation and its top its height above that', () => {
  const [box] = boxesInStudy(readingCorner)
  assert.deepEqual(box && { bottom: box.bottom, top: box.top }, { bottom: 200, top: 940 })
})

test('a turned Piece is turned counterclockwise about its centre seen from above', () => {
  // Turned by 45°, its centre at (2500, 1600), half its diagonal 565.685 mm: its back's near end now points south.
  assert.deepEqual(
    boxInStudy(turnedArmchair),
    standing(armchair, [2500, 1034.315], [3065.685, 1600], [2500, 2165.685], [1934.315, 1600])
  )
})

test('a Piece along an edge running north lies along it, its depth reaching west into the Room', () => {
  assert.deepEqual(
    boxInStudy({ product: 'Sideboard', edge: 1, offset: 1000, distance: 100, turn: 0, elevation: 0 }),
    standing(sideboard, [4100, 1000], [4100, 2200], [3680, 2200], [3680, 1000])
  )
})

test('a Piece along an edge of no length has no box', () => {
  // The Kitchen with its south-east corner listed twice, so its edge 1 runs from that corner to itself.
  const room: Room = {
    ...kitchen,
    footprint: [
      [6000, 0],
      [9200, 0],
      [9200, 0],
      [9200, 2800],
      [6000, 2800]
    ]
  }
  const piece: Piece = { product: 'Side table', edge: 1, offset: 0, distance: 0, turn: 0, elevation: 0 }
  assert.deepEqual(boxesOf(room, { name: 'Test', pieces: [piece] }, sampleProducts), [])
})

test('a box names its Piece by its index among the Pieces, after one with no box', () => {
  const noEdge: Piece = { ...sideTableAtDistance, edge: atticStudy.footprint.length }
  const furnishing: Furnishing = { name: 'Test', pieces: [noEdge, turnedArmchair, sideTableAtDistance] }
  assert.deepEqual(
    boxesOf(atticStudy, furnishing, sampleProducts).map(({ piece, product }) => [piece, product.name]),
    [
      [1, 'Armchair'],
      [2, 'Side table']
    ]
  )
})
