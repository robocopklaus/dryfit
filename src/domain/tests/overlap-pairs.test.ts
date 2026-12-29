import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kitchen, wall } from '../../../scripts/sample-data.ts'
import { type Room, roomSchema, wholeHomeSchema } from '../index.ts'

type Part = 'west' | 'east' | 'south'

const orders: Part[][] = [
  ['west', 'east', 'south'],
  ['south', 'west', 'east'],
  ['west', 'south', 'east']
]

/**
 * The Kitchen's Footprint in three parts, in the given order: two that meet at x 7600, and one south of both with a
 * tooth 20 mm deep that reaches the given width over each of them.
 */
const partsOf = (order: Part[], width: number): Room['footprint'][] => {
  const parts: Record<Part, Room['footprint']> = {
    west: [
      [6000, 1400],
      [7600, 1400],
      [7600, 2800],
      [6000, 2800]
    ],
    east: [
      [7600, 1400],
      [9200, 1400],
      [9200, 2800],
      [7600, 2800]
    ],
    south: [
      [6000, 0],
      [9200, 0],
      [9200, 1400],
      [7600 + width, 1400],
      [7600 + width, 1420],
      [7600 - width, 1420],
      [7600 - width, 1400],
      [6000, 1400]
    ]
  }
  return order.map(part => parts[part])
}

const levelFace = (footprint: Room['footprint']): Room['ceiling'][number] => footprint.map(([x, y]) => [x, y, 2450])

const roomWith = (order: Part[], width: number): object => ({
  ...kitchen,
  ceiling: partsOf(order, width).map(levelFace)
})

const homeWith = (order: Part[], width: number): object => {
  const rooms = partsOf(order, width).map((footprint, i) => ({
    ...kitchen,
    name: `Room ${i + 1}`,
    footprint,
    edges: footprint.map(() => wall),
    ceiling: [levelFace(footprint)],
    openings: [],
    fixtures: []
  }))
  return { name: 'Villa', storeys: [{ name: 'Ground floor', elevation: 0, rooms }] }
}

/** The indices of the parts that overlap an earlier one: the south part once it follows another, and each that follows it. */
const laterOfPairs = (order: Part[]): number[] =>
  order.flatMap((part, i) => (i > 0 && (part === 'south' || order.slice(0, i).includes('south')) ? [i] : []))

test('Ceiling faces are checked for overlaps pair by pair, whatever their order', () => {
  for (const order of orders) {
    assert.ok(roomSchema.safeParse(roomWith(order, 4)).success, order.join())
    assert.deepEqual(
      roomSchema.safeParse(roomWith(order, 6)).error?.issues.map(({ path, message }) => ({ path, message })),
      laterOfPairs(order).map(i => ({ path: ['ceiling', i], message: 'ceilingFacesMustNotOverlap' })),
      order.join()
    )
  }
})

test('the Rooms of a Storey are checked for overlaps pair by pair, whatever their order', () => {
  for (const order of orders) {
    assert.ok(wholeHomeSchema.safeParse(homeWith(order, 4)).success, order.join())
    assert.deepEqual(
      wholeHomeSchema.safeParse(homeWith(order, 6)).error?.issues.map(({ path, message }) => ({ path, message })),
      laterOfPairs(order).map(i => ({
        path: ['storeys', 0, 'rooms', i, 'footprint'],
        message: 'footprintsMustNotOverlap'
      })),
      order.join()
    )
  }
})

test('a Ceiling face overlapping two that run opposite ways and overlap each other within the Tolerance is rejected', () => {
  const [west, east, south] = partsOf(['west', 'east', 'south'], 6)
  // West and east overlap by 4 mm, and the south face each of them by 8 mm.
  const widened = [
    west?.map(([x, y]) => [x === 7600 ? 7602 : x, y]),
    east?.map(([x, y]) => [x === 7600 ? 7598 : x, y]).toReversed(),
    south
  ]
  const ceiling = widened.map(face => face?.map(([x, y]) => [x, y, 2450]))
  assert.deepEqual(
    roomSchema.safeParse({ ...kitchen, ceiling }).error?.issues.map(({ path, message }) => ({ path, message })),
    [{ path: ['ceiling', 2], message: 'ceilingFacesMustNotOverlap' }]
  )
})
