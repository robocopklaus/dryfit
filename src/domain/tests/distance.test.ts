import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import {
  bench,
  cabinet,
  pantry,
  readingCorner,
  sampleProducts,
  sideTables,
  stoveShelf,
  summerSeating
} from '../../../scripts/sample-furnishings.ts'
import { type Distance, distancesOf, type Furnishing, type Piece, type Room } from '../index.ts'

const products = [...sampleProducts, cabinet]

/** The lengths of the Distances of the Furnishing's Piece with the index, in millimetres, ≈ before an Unmeasured one. */
const lengthsOf = (room: Room, furnishing: Furnishing, piece: number): string[] =>
  distancesOf(room, furnishing, products, piece).map(
    ({ from: [ax, ay], to: [bx, by], isUnmeasured }) =>
      `${isUnmeasured ? '≈ ' : ''}${Math.round(Math.hypot(bx - ax, by - ay))}`
  )

/** The lengths of the first Piece's Distances, with the others around it. */
const lengthsOfFirst = (room: Room, ...pieces: Piece[]): string[] => lengthsOf(room, { name: 'Test', pieces }, 0)

/** A Piece along the Room's edge 0, unturned and on the Floor but for the changes. */
const piece = (product: string, offset: number, distance: number, changes: Partial<Piece> = {}): Piece => ({
  product,
  edge: 0,
  offset,
  distance,
  turn: 0,
  elevation: 0,
  ...changes
})

/** The Kitchen, 3200 mm along its edge 0 and 2800 mm deep, without its Beam: nothing but its Walls. */
const emptyKitchen: Room = { ...kitchen, fixtures: [] }

/** The empty Kitchen with a Wall across its north-east corner at 45°, from (9200, 1800) to (8200, 2800). */
const cornered: Room = {
  ...emptyKitchen,
  footprint: [
    [6000, 0],
    [9200, 0],
    [9200, 1800],
    [8200, 2800],
    [6000, 2800]
  ],
  edges: [...emptyKitchen.edges, { kind: 'wall' }]
}

test('a Piece has a Distance to the nearest Fixture, Piece or edge each way along and square to its edge', () => {
  // Along its edge, away from it, back along it and towards it: to the Stair, the Plinth, and two Walls.
  assert.deepEqual(lengthsOf(livingRoom, summerSeating, 1), ['400', '≈ 1200', '1250', '450'])
  // The Armchair, turned by 45°, from its corners: it overlaps the column and the Side table, which so do not count.
  assert.deepEqual(lengthsOf(atticStudy, readingCorner, 1), ['1134', '1434', '1934', '1034'])
  // The Side table to the column, two Walls and the hanging Sideboard.
  assert.deepEqual(lengthsOf(atticStudy, readingCorner, 2), ['750', '1750', '1600', '980'])
  // The Shelf touches the Wall at its back.
  assert.deepEqual(lengthsOf(atticBedroom, sideTables, 2), ['2500', '2950', '300'])
  // The Shelf hangs above the Plinth and touches the chimney.
  assert.deepEqual(lengthsOf(livingRoom, stoveShelf, 0), ['3350', '2350', '1850'])
  // The Bench between two Open edges, facing the Wall with the Door.
  assert.deepEqual(lengthsOf(coveredBalcony, bench, 0), ['750', '1000', '750'])
})

test('the Distances of a turned Piece run from its corners', () => {
  // The Side table turned by 30°, its centre at (7225, 1225), reaches 225 mm times cos 30° plus sin 30° each way: 307.
  assert.deepEqual(lengthsOfFirst(emptyKitchen, piece('Side table', 1000, 1000, { turn: 30 })), [
    '1668',
    '1268',
    '918',
    '918'
  ])
})

test('a Distance of up to the Tolerance is none, and a longer one is', () => {
  // The Side table, 450 mm wide and deep, near the Wall it is set out from and near the one at that Wall's start.
  assert.deepEqual(lengthsOfFirst(emptyKitchen, piece('Side table', 4, 4)), ['2746', '2346'])
  assert.deepEqual(lengthsOfFirst(emptyKitchen, piece('Side table', 6, 6)), ['2744', '2344', '6', '6'])
})

test('a Piece counts once it shares more than the Tolerance of height', () => {
  // The Side table is 550 mm high, the Sideboard hangs in front of it.
  const sideTable = piece('Side table', 1000, 0)
  const sideboard = (elevation: number): Piece => piece('Sideboard', 600, 1000, { elevation })
  assert.deepEqual(lengthsOfFirst(emptyKitchen, sideTable, sideboard(546)), ['1750', '2350', '1000'])
  assert.deepEqual(lengthsOfFirst(emptyKitchen, sideTable, sideboard(544)), ['1750', '550', '1000'])
})

/** The Cabinet, 2000 mm high, from x 6400 to 7000, beside the Kitchen's Beam from x 7500 to 7700, whose lower edge is 2200. */
const besideBeam = (elevation: number): Piece => piece('Cabinet', 400, 0, { elevation })

/** The Side table behind the Living room's tiled stove, which reaches up to y 2900 and 1200 mm high, in front of the chimney up to y 2400. */
const beforePlinth = (elevation: number): Piece => piece('Side table', 1950, 3500, { elevation })

test('a Beam counts from its lower edge up and a Plinth up to its upper edge', () => {
  assert.deepEqual(lengthsOfFirst(kitchen, besideBeam(204)), ['2200', '2200', '400'])
  assert.deepEqual(lengthsOfFirst(kitchen, besideBeam(206)), ['500', '2200', '400'])
  assert.deepEqual(lengthsOfFirst(livingRoom, beforePlinth(1196)), ['1100', '1050', '550', '1100'])
  assert.deepEqual(lengthsOfFirst(livingRoom, beforePlinth(1194)), ['1100', '1050', '550', '≈ 600'])
})

/** The Cabinet from x 7000 to 7600, the Side table reaching into it from its far side. */
const besideTable = (shared: number): string[] =>
  lengthsOfFirst(emptyKitchen, piece('Cabinet', 1000, 0), piece('Side table', 1600 - shared, 0))

test('what a Piece overlaps by more than the Tolerance does not count, and the Distance goes to what lies beyond', () => {
  assert.deepEqual(besideTable(4), ['2200', '1000'])
  assert.deepEqual(besideTable(6), ['1600', '2200', '1000'])
})

/** The Cabinet from x 7000 to 7600, the Side table 400 mm in front of it, reaching beside it from its far side. */
const beforeTable = (shared: number): string[] =>
  lengthsOfFirst(emptyKitchen, piece('Cabinet', 1000, 0), piece('Side table', 1600 - shared, 1000))

test('what reaches beside a Piece by up to the Tolerance does not stand in front of it', () => {
  assert.deepEqual(beforeTable(4), ['1600', '2200', '1000'])
  assert.deepEqual(beforeTable(6), ['1600', '400', '1000'])
})

test('a Wall slightly off the direction beside a Piece does not stand in front of it, one across it does', () => {
  // The east Wall leans 1° into the Kitchen, 49 mm over its depth, the Cabinet standing 10 mm off its near end.
  const leaning: Room = {
    ...emptyKitchen,
    footprint: [
      [6000, 0],
      [9200, 0],
      [9151, 2800],
      [6000, 2800]
    ]
  }
  assert.deepEqual(lengthsOfFirst(leaning, piece('Cabinet', 2579, 0)), ['11', '2200', '2579'])
  // A Wall across the corner at 45° counts both ways, up to the Tolerance from the Piece's corner.
  assert.deepEqual(lengthsOfFirst(cornered, piece('Cabinet', 2200, 1400)), ['205', '205', '2200', '1400'])
})

test('a Piece has no Distance in a direction in which it reaches out of the Footprint', () => {
  // The Living room is L-shaped: its Wall from (3500, 3000) to (3500, 5000) ends its part to the north.
  const outBy = (out: number): string[] => lengthsOfFirst(livingRoom, piece('Cabinet', 2900 + out, 3200))
  assert.deepEqual(outBy(-100), ['100', '1200', '1400', '3200'])
  assert.deepEqual(outBy(100), ['1200', '1600', '3200'])
  assert.deepEqual(outBy(500), ['1200', '2000', '3200'])
  // Beyond a notch in the Kitchen's Footprint from the north, 1000 mm wide and slanted on one side, the Room goes on.
  const notched: Room = {
    ...emptyKitchen,
    footprint: [
      [6000, 0],
      [9200, 0],
      [9200, 2800],
      [8200, 2800],
      [8200, 1000],
      [7200, 1000],
      [7000, 2800],
      [6000, 2800]
    ],
    edges: Array.from({ length: 8 }, () => ({ kind: 'wall' }))
  }
  // Out to the north as well, and to the east by about a third of its width, then by nearly all of it.
  assert.deepEqual(lengthsOfFirst(notched, piece('Cabinet', 800, 1000)), ['800', '1000'])
  assert.deepEqual(lengthsOfFirst(notched, piece('Cabinet', 1150, 1000)), ['1150', '1000'])
})

test('the line of a Distance runs in the middle of the places that are as near', () => {
  // The Tall cabinet stands from x 7400 to 8000 and from y 0 to 600.
  const [, ahead] = distancesOf(emptyKitchen, pantry, products, 0)
  const expected: Distance = { from: [7700, 600], to: [7700, 2800], isUnmeasured: false }
  assert.deepEqual(ahead, expected)
})

test('every Distance is Unmeasured in a Room whose Footprint is, and one to an Unmeasured Fixture is', () => {
  assert.deepEqual(lengthsOfFirst(kitchenDiner, piece('Side table', 1000, 1000)), [
    '≈ 1750',
    '≈ 1750',
    '≈ 1000',
    '≈ 1000'
  ])
  // Between two Pieces as well.
  assert.deepEqual(lengthsOfFirst(kitchenDiner, piece('Side table', 0, 0), piece('Side table', 1000, 0)), [
    '≈ 550',
    '≈ 2750'
  ])
  // The Study's column, Unmeasured, beside the Side table of the Reading corner.
  const [column] = atticStudy.fixtures
  assert.ok(column)
  const room: Room = { ...atticStudy, fixtures: [{ ...column, isMeasured: false }] }
  assert.deepEqual(lengthsOf(room, readingCorner, 2), ['≈ 750', '1750', '1600', '980'])
})

test('a Piece without a box has no Distance', () => {
  assert.deepEqual(lengthsOfFirst(kitchen, piece('No product', 0, 0)), [])
  assert.deepEqual(lengthsOf(kitchen, pantry, 1), [])
})

test('a Room turned by any angle keeps its Distances, and their lines turn with it', () => {
  const furnished: [Room, Furnishing][] = [
    [livingRoom, summerSeating],
    [livingRoom, stoveShelf],
    [atticStudy, readingCorner],
    [atticBedroom, sideTables],
    [coveredBalcony, bench],
    [cornered, { name: 'Test', pieces: [piece('Cabinet', 2200, 1400)] }],
    // The Side table reaches beside the Cabinet by the Tolerance, which rounding must not decide.
    [emptyKitchen, { name: 'Test', pieces: [piece('Cabinet', 1000, 0), piece('Side table', 1595, 1000)] }]
  ]
  for (let degrees = 0; degrees < 360; degrees += 7.3) {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    const turned = ([x, y]: Distance['from']): Distance['from'] => [x * cos - y * sin, x * sin + y * cos]
    for (const [room, furnishing] of furnished) {
      const turnedRoom: Room = {
        ...room,
        footprint: room.footprint.map(turned),
        fixtures: room.fixtures.map(fixture => ({ ...fixture, outline: fixture.outline.map(turned) }))
      }
      for (const i of furnishing.pieces.keys()) {
        const straight = distancesOf(room, furnishing, products, i)
        const actual = distancesOf(turnedRoom, furnishing, products, i)
        const where = `${room.name}, ${furnishing.name}, Piece ${i + 1}, ${degrees}°`
        assert.equal(actual.length, straight.length, where)
        for (const [j, { from, to, isUnmeasured }] of straight.entries()) {
          const line = actual[j]
          assert.ok(line, where)
          assert.equal(line.isUnmeasured, isUnmeasured, where)
          for (const [expected, found] of [
            [turned(from), line.from],
            [turned(to), line.to]
          ] as const)
            assert.ok(Math.hypot(expected[0] - found[0], expected[1] - found[1]) < 0.01, where)
        }
      }
    }
  }
})
