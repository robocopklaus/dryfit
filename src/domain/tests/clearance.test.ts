import assert from 'node:assert/strict'
import { test } from 'node:test'
import { livingRoom } from '../../../scripts/sample-data.ts'
import { sampleProducts } from '../../../scripts/sample-furnishings.ts'
import { boxesOf, type Conflict, type Opening, type Piece, type WallOpening } from '../index.ts'

/**
 * Where each Opening here lies: in the Living room's south Wall, from x 3600 to 4500 at y = 0, the Living room to the
 * north of it.
 */
const place = { edge: 0, offset: 3600, width: 900, height: 2100 }

/** Its Leaf hinged at x = 4500 when on the left, as seen from inside facing the Door, and at x = 3600 on the right. */
const hingedDoor = (hinge: 'left' | 'right', swing: 'in' | 'out' = 'in'): WallOpening => ({
  kind: 'door',
  ...place,
  leaf: { kind: 'hinged', hinge, swing }
})
/** Its two Leaves meeting `split` from its side at x = 3600. */
const doubleDoor = (split: number): WallOpening => ({
  kind: 'door',
  ...place,
  leaf: { kind: 'double', swing: 'in', split }
})
const slidingDoor: WallOpening = { kind: 'door', ...place, leaf: { kind: 'sliding' } }
const passage: WallOpening = { kind: 'passage', ...place }
/** Its sill at 900 and its top at 2100. */
const window: WallOpening = { kind: 'window', ...place, sill: 900, height: 1200, swing: 'in' }

/** A Side table, 450 mm wide and deep and 550 mm high, its corner nearest the origin at (x, y) before it is turned. */
const sideTable = (x: number, y: number, turn = 0): Piece => ({
  product: 'Side table',
  edge: 0,
  offset: x,
  distance: y,
  turn,
  elevation: 0
})

/** The Tall cabinet, 600 mm wide and deep and 2000 mm high, its corner nearest the origin at (x, y). */
const tallCabinet = (x: number, y: number): Piece => ({ ...sideTable(x, y), product: 'Tall cabinet' })

/** What the one Piece blocks in the Living room with only these Openings. */
const conflictsWith = (piece: Piece, ...openings: Opening[]): Conflict[] | undefined =>
  boxesOf({ ...livingRoom, openings }, { name: 'Test', pieces: [piece] }, sampleProducts)[0]?.conflicts

const blocksDoor: Conflict = { message: 'pieceBlocksOpening', kind: 'door', opening: 0 }
const blocksWindow: Conflict = { message: 'pieceBlocksOpening', kind: 'window', opening: 0 }

test('a Piece may reach the Tolerance into the 600 mm in front of a Door, clear of its swing, and blocks it beyond', () => {
  // Up to x 3800, where the Leaf's arc about (4500, 0) stays below y = 566.
  assert.deepEqual(conflictsWith(sideTable(3350, 596), hingedDoor('left')), [])
  assert.deepEqual(conflictsWith(sideTable(3350, 594), hingedDoor('left')), [blocksDoor])
})

test("a Piece may reach the Tolerance past an open Leaf's line and blocks the Door beyond", () => {
  assert.deepEqual(conflictsWith(sideTable(4496, 650), hingedDoor('left')), [])
  assert.deepEqual(conflictsWith(sideTable(4494, 650), hingedDoor('left')), [blocksDoor])
  assert.deepEqual(conflictsWith(sideTable(3154, 650), hingedDoor('right')), [])
  assert.deepEqual(conflictsWith(sideTable(3156, 650), hingedDoor('right')), [blocksDoor])
})

test('a Piece may reach the Tolerance past the open line of either of the two Leaves of a Door and blocks it beyond', () => {
  // The wide Leaf, 800 mm wide, turns at x = 3600 when it is the near one and at x = 4500 when it is the far one.
  assert.deepEqual(conflictsWith(sideTable(3154, 650), doubleDoor(800)), [])
  assert.deepEqual(conflictsWith(sideTable(3156, 650), doubleDoor(800)), [blocksDoor])
  assert.deepEqual(conflictsWith(sideTable(4496, 650), doubleDoor(100)), [])
  assert.deepEqual(conflictsWith(sideTable(4494, 650), doubleDoor(100)), [blocksDoor])
})

/**
 * The Side table turned so the middle of its side reaches `shared` mm into the arc of the hinged Door's Leaf where the
 * Leaf stands open at 60°, about 775 mm from the Wall, its lowest corner more than 650 mm from it.
 */
const atArc = (hinge: 'left' | 'right', shared: number): Piece => {
  const [hingeX, towards] = hinge === 'left' ? [4500, -1] : [3600, 1]
  const toCentre = 900 - shared + 225
  return sideTable(
    hingeX + towards * toCentre * Math.cos(Math.PI / 3) - 225,
    toCentre * Math.sin(Math.PI / 3) - 225,
    -towards * 30
  )
}

test("a Piece's side may reach the Tolerance into a Leaf's arc and blocks the Door beyond", () => {
  for (const hinge of ['left', 'right'] as const) {
    assert.deepEqual(conflictsWith(atArc(hinge, 4), hingedDoor(hinge)), [])
    assert.deepEqual(conflictsWith(atArc(hinge, 6), hingedDoor(hinge)), [blocksDoor])
  }
})

test('a Piece hanging above a Door may reach the Tolerance below its top and blocks it beyond', () => {
  // The Shelf, 300 mm high, its top below the Ceiling at 2500.
  const shelf: Piece = { ...sideTable(3650, 0), product: 'Shelf' }
  assert.deepEqual(conflictsWith({ ...shelf, elevation: 2096 }, hingedDoor('left')), [])
  assert.deepEqual(conflictsWith({ ...shelf, elevation: 2094 }, hingedDoor('left')), [blocksDoor])
})

test('a Piece in front of a sliding Door, of a Door that swings out or of a Passage blocks it', () => {
  const inFront = sideTable(3800, 500)
  assert.deepEqual(conflictsWith(inFront, slidingDoor), [blocksDoor])
  assert.deepEqual(conflictsWith(inFront, hingedDoor('left', 'out')), [blocksDoor])
  assert.deepEqual(conflictsWith(inFront, passage), [{ message: 'pieceBlocksOpening', kind: 'passage', opening: 0 }])
})

test('a Piece beyond the 600 mm in front of a Door blocks it where its Leaf swings in and not where it swings out', () => {
  const beyond = sideTable(4000, 610)
  assert.deepEqual(conflictsWith(beyond, hingedDoor('left', 'in')), [blocksDoor])
  assert.deepEqual(conflictsWith(beyond, hingedDoor('left', 'out')), [])
})

test('a Piece both in the swing of a Leaf and in the 600 mm in front of its Door blocks it once', () => {
  const inBoth = sideTable(3800, 100)
  assert.deepEqual(conflictsWith(inBoth, hingedDoor('left')), [blocksDoor])
  assert.deepEqual(conflictsWith(inBoth, hingedDoor('right')), [blocksDoor])
})

test('a Piece may reach the Tolerance into the 600 mm in front of a Window that swings in and blocks it beyond', () => {
  assert.deepEqual(conflictsWith(tallCabinet(3700, 596), window), [])
  assert.deepEqual(conflictsWith(tallCabinet(3700, 594), window), [blocksWindow])
})

test("a Piece may reach the Tolerance across a Window's width from the side and blocks it beyond", () => {
  assert.deepEqual(conflictsWith(tallCabinet(3004, 100), window), [])
  assert.deepEqual(conflictsWith(tallCabinet(3006, 100), window), [blocksWindow])
  assert.deepEqual(conflictsWith(tallCabinet(4496, 100), window), [])
  assert.deepEqual(conflictsWith(tallCabinet(4494, 100), window), [blocksWindow])
})

test('a Piece in front of a Window may reach the Tolerance above its sill and blocks it beyond', () => {
  // The Side table's top at 904, then at 906.
  assert.deepEqual(conflictsWith({ ...sideTable(3800, 0), elevation: 354 }, window), [])
  assert.deepEqual(conflictsWith({ ...sideTable(3800, 0), elevation: 356 }, window), [blocksWindow])
})

test('a Piece hanging above a Window may reach the Tolerance below its top and blocks it beyond', () => {
  const shelf: Piece = { ...sideTable(3650, 0), product: 'Shelf' }
  assert.deepEqual(conflictsWith({ ...shelf, elevation: 2096 }, window), [])
  assert.deepEqual(conflictsWith({ ...shelf, elevation: 2094 }, window), [blocksWindow])
})

test('a Piece hanging above the lower side of a sloping Window may reach the Tolerance below its higher side', () => {
  // The Window's top at 1400 on its lower side and at 2100 on its higher one, the Shelf over 100 mm of the lower one.
  const risingToFar: WallOpening = { ...window, height: 500, farHeight: 1200 }
  const overNear: Piece = { ...sideTable(2900, 0), product: 'Shelf' }
  assert.deepEqual(conflictsWith({ ...overNear, elevation: 2096 }, risingToFar), [])
  assert.deepEqual(conflictsWith({ ...overNear, elevation: 2094 }, risingToFar), [blocksWindow])

  const risingToNear: WallOpening = { ...window, height: 1200, farHeight: 500 }
  const overFar: Piece = { ...sideTable(4400, 0), product: 'Shelf' }
  assert.deepEqual(conflictsWith({ ...overFar, elevation: 2096 }, risingToNear), [])
  assert.deepEqual(conflictsWith({ ...overFar, elevation: 2094 }, risingToNear), [blocksWindow])
})

test('a Piece in front of fixed glazing, of a Window that swings out or of a roof Window blocks nothing, and each counts in the index of an Opening', () => {
  const { swing: _swing, ...fixedGlazing } = window
  const roofWindow: Opening = {
    kind: 'window',
    face: 0,
    corners: [
      [3600, 0],
      [4500, 0],
      [4500, 600],
      [3600, 600]
    ]
  }
  const withoutClearance: Opening[] = [fixedGlazing, { ...window, swing: 'out' }, roofWindow]
  assert.deepEqual(conflictsWith(tallCabinet(3700, 0), ...withoutClearance), [])
  assert.deepEqual(conflictsWith(tallCabinet(3700, 0), ...withoutClearance, window), [{ ...blocksWindow, opening: 3 }])
})
