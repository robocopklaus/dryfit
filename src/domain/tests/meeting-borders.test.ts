import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kitchen, wall } from '../../../scripts/sample-data.ts'
import { type Room, roomSchema, wholeHomeSchema } from '../index.ts'

type Outline = Room['footprint']

/**
 * The Kitchen's Footprint split in three: two parts that meet at x 7600, and one south of both with a tooth 10 mm wide
 * that reaches the given depth over them, half over each. It is 6.2 mm thick where it is 10 mm deep, and 4.1 mm where it
 * is 5 mm deep.
 */
const partsWithTooth = (depth: number): Outline[] => [
  [
    [6000, 1400],
    [7600, 1400],
    [7600, 2800],
    [6000, 2800]
  ],
  [
    [7600, 1400],
    [9200, 1400],
    [9200, 2800],
    [7600, 2800]
  ],
  [
    [6000, 0],
    [9200, 0],
    [9200, 1400],
    [7605, 1400],
    [7600, 1400 + depth],
    [7595, 1400],
    [6000, 1400]
  ]
]

const levelFace = (outline: Outline): Room['ceiling'][number] => outline.map(([x, y]) => [x, y, 2450])

const parseRoom = (depth: number) => roomSchema.safeParse({ ...kitchen, ceiling: partsWithTooth(depth).map(levelFace) })

const parseHome = (depth: number) => {
  const rooms = partsWithTooth(depth).map((footprint, i) => ({
    ...kitchen,
    name: `Room ${i + 1}`,
    footprint,
    edges: footprint.map(() => wall),
    ceiling: [levelFace(footprint)],
    openings: [],
    fixtures: []
  }))
  return wholeHomeSchema.safeParse({ name: 'Villa', storeys: [{ name: 'Ground floor', elevation: 0, rooms }] })
}

test('a Ceiling face that overlaps two others where they meet is judged by the whole overlap', () => {
  assert.ok(parseRoom(5).success)
  assert.deepEqual(
    parseRoom(10).error?.issues.map(({ path, message }) => ({ path, message })),
    [{ path: ['ceiling', 2], message: 'ceilingFacesMustNotOverlap' }]
  )
})

test('a Room that overlaps two others where they meet is judged by the whole overlap', () => {
  assert.ok(parseHome(5).success)
  assert.deepEqual(
    parseHome(10).error?.issues.map(({ path, message }) => ({ path, message })),
    [{ path: ['storeys', 0, 'rooms', 2, 'footprint'], message: 'footprintsMustNotOverlap' }]
  )
})
