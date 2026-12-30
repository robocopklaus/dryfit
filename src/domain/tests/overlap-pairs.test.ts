import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { z } from 'zod'
import { kitchen, wall } from '../../../scripts/sample-data.ts'
import { type Room, roomSchema, wholeHomeSchema } from '../index.ts'

type Footprint = Room['footprint']
type Part = 'west' | 'east' | 'south'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the input is rejected with exactly these issues, or accepted without any. */
const reportsExactly = ({ error }: z.ZodSafeParseResult<unknown>, ...issues: Issue[]): void =>
  assert.deepEqual(error?.issues.map(({ path, message }) => ({ path, message })) ?? [], issues)

/** An order to list the parts in, with the indices of the parts that then overlap an earlier one. */
interface Order {
  parts: Part[]
  overlapping: number[]
}

const orders: Order[] = [
  { parts: ['west', 'east', 'south'], overlapping: [2] },
  { parts: ['south', 'west', 'east'], overlapping: [1, 2] },
  { parts: ['west', 'south', 'east'], overlapping: [1, 2] }
]

/**
 * The Kitchen's Footprint in three parts: two that meet at x 7600, and one south of both with a tooth 20 mm deep that
 * reaches the given width over each of them.
 */
const partsWithTooth = (width: number): Record<Part, Footprint> => ({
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
})

const levelFace = (footprint: Footprint): Room['ceiling'][number] => footprint.map(([x, y]) => [x, y, 2450])

const kitchenWithFaces = (footprints: Footprint[]): Room => ({
  ...kitchen,
  ceiling: footprints.map(levelFace),
  openings: [],
  fixtures: []
})

test('Ceiling faces are checked for overlaps pair by pair, whatever their order', () => {
  for (const { parts, overlapping } of orders) {
    const parsed = (width: number) =>
      roomSchema.safeParse(kitchenWithFaces(parts.map(part => partsWithTooth(width)[part])))

    reportsExactly(parsed(4))
    reportsExactly(
      parsed(6),
      ...overlapping.map(i => ({ path: ['ceiling', i], message: 'ceilingFacesMustNotOverlap' }))
    )
  }
})

test('a Ceiling face overlapping two that run opposite ways and overlap each other within the Tolerance is rejected', () => {
  const { south } = partsWithTooth(6)
  const west: Footprint = [
    [6000, 1400],
    [7602, 1400],
    [7602, 2800],
    [6000, 2800]
  ]
  const clockwiseEast: Footprint = [
    [7598, 1400],
    [7598, 2800],
    [9200, 2800],
    [9200, 1400]
  ]

  reportsExactly(roomSchema.safeParse(kitchenWithFaces([west, clockwiseEast, south])), {
    path: ['ceiling', 2],
    message: 'ceilingFacesMustNotOverlap'
  })
})

/** A Home of one Storey with a Room over each Footprint, a Wall on every edge and a level Ceiling. */
const homeWithRooms = (footprints: Footprint[]): object => ({
  name: 'Villa',
  storeys: [
    {
      name: 'Ground floor',
      elevation: 0,
      rooms: footprints.map((footprint, i) => ({
        name: `Room ${i + 1}`,
        footprint,
        edges: footprint.map(() => wall),
        ceiling: [levelFace(footprint)],
        openings: [],
        fixtures: []
      }))
    }
  ]
})

test('the Footprints of a Storey are checked for overlaps pair by pair, whatever their order', () => {
  for (const { parts, overlapping } of orders) {
    const parsed = (width: number) =>
      wholeHomeSchema.safeParse(homeWithRooms(parts.map(part => partsWithTooth(width)[part])))

    reportsExactly(parsed(4))
    reportsExactly(
      parsed(6),
      ...overlapping.map(i => ({
        path: ['storeys', 0, 'rooms', i, 'footprint'],
        message: 'footprintsMustNotOverlap'
      }))
    )
  }
})
