import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, coveredBalcony, kitchen, openEdge, wall } from '../../scripts/sample-data.ts'
import { roomSchema } from './index.ts'

/** The Storey every Room here belongs to, as `roomSchema` requires one. */
const storeyId = '00000000-0000-4000-8000-000000000000'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues, each custom one reporting a message key (CODING_STANDARDS.md). */
const rejectsWith = (room: unknown, ...issues: Issue[]): void => {
  const { error } = roomSchema.safeParse(room)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
  for (const { code, message } of error.issues) if (code === 'custom') assert.match(message, /^[a-z][a-zA-Z0-9]*$/)
}

const intersectsItselfIssue = { path: ['footprint'], message: 'footprintMustNotIntersectItself' }
const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }

test('a self-intersecting Footprint is rejected', () => {
  const footprint = [
    [0, 0],
    [4200, 3600],
    [4200, 0],
    [0, 3600]
  ]

  rejectsWith({ storeyId, ...atticStudy, footprint }, intersectsItselfIssue)
})

test('a clockwise Footprint is rejected', () => {
  const footprint = [
    [0, 0],
    [0, 3600],
    [4200, 3600],
    [4200, 0]
  ]

  // Reversed, the study's Openings land on its knee walls and would reach above the Ceiling.
  rejectsWith({ storeyId, ...atticStudy, footprint, openings: [] }, clockwiseIssue)
})

test('a Footprint with fewer than three corners is rejected', () => {
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  rejectsWith(
    { storeyId, ...atticStudy, footprint },
    {
      path: ['footprint'],
      message: 'Too small: expected array to have >=3 items'
    }
  )
})

/** A Footprint whose fifth corner pokes the given depth through its first Wall, so it encloses only x 7000 to 9200. */
const footprintPokingThroughWall = (depth: number) => [
  [6000, 0],
  [9200, 0],
  [9200, 2800],
  [7000, 2800],
  [7000, -depth]
]

test('a Footprint intersecting itself by less than 5 mm passes', () => {
  const ceiling = [
    [
      [7000, 0, 2450],
      [9200, 0, 2450],
      [9200, 2800, 2450],
      [7000, 2800, 2450]
    ]
  ]
  // The Ceiling covers only the enclosed region, so the edges along the sliver west of x 7000 are Open edges.
  const edges = [openEdge, wall, wall, wall, openEdge]
  const room = {
    storeyId,
    ...kitchen,
    footprint: footprintPokingThroughWall(4),
    edges,
    ceiling
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Footprint intersecting itself by more than 5 mm is rejected', () => {
  rejectsWith({ storeyId, ...kitchen, footprint: footprintPokingThroughWall(6) }, intersectsItselfIssue)
})

test('a Footprint with an edge shorter than 5 mm is rejected', () => {
  const repeatedCorner = [
    [6000, 0],
    [9200, 0],
    [9200, 0],
    [9200, 2800],
    [6000, 2800]
  ]
  const shortEdgeIssue = { path: ['footprint'], message: 'footprintEdgesTooShort' }
  const shortEdge = [
    [6000, 0],
    [9200, 0],
    [9200, 4],
    [9200, 2800],
    [6000, 2800]
  ]

  rejectsWith({ storeyId, ...kitchen, footprint: repeatedCorner }, shortEdgeIssue)
  rejectsWith({ storeyId, ...kitchen, footprint: shortEdge }, shortEdgeIssue)
})

test('a Footprint hiding a loop behind a shallow crossing is rejected', () => {
  const footprint = [
    [6000, 0],
    [9200, 0],
    [9200, 2800],
    [7000, 2800],
    [7000, -4],
    [6000, -1000]
  ]

  rejectsWith({ storeyId, ...kitchen, footprint }, intersectsItselfIssue)
})

test('a Footprint winding around a region twice is rejected', () => {
  const pentagram = [
    [7600, 2800],
    [6777, 267],
    [8931, 1833],
    [6269, 1833],
    [8423, 267]
  ]

  rejectsWith({ storeyId, ...kitchen, footprint: pentagram }, intersectsItselfIssue)
})

test('a figure-8 Footprint whose edges cross is rejected', () => {
  const figure8 = [
    [6000, 0],
    [9200, 2000],
    [9200, 0],
    [6000, 2800]
  ]

  rejectsWith({ storeyId, ...kitchen, footprint: figure8 }, intersectsItselfIssue)
})

test('a Footprint with all corners on one line is rejected', () => {
  const footprint = [
    [6000, 0],
    [9200, 0],
    [7000, 0]
  ]

  rejectsWith({ storeyId, ...kitchen, footprint }, { path: ['footprint'], message: 'footprintMustEncloseArea' })
})

test('a Railing on a Wall is rejected', () => {
  const [south, east, , west] = coveredBalcony.edges
  const edges = [south, east, { ...wall, railing: 1000 }, west]

  rejectsWith({ storeyId, ...coveredBalcony, edges }, { path: ['edges', 2], message: 'Unrecognized key: "railing"' })
})

test('a Railing of height 0 is rejected', () => {
  const [, east, house, west] = coveredBalcony.edges
  const edges = [{ ...openEdge, railing: 0 }, east, house, west]

  rejectsWith(
    { storeyId, ...coveredBalcony, edges },
    { path: ['edges', 0, 'railing'], message: 'Too small: expected number to be >0' }
  )
})

test('a Railing 1 mm high passes', () => {
  const [, east, house, west] = coveredBalcony.edges
  const edges = [{ ...openEdge, railing: 1 }, east, house, west]
  const room = { storeyId, ...coveredBalcony, edges }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Room with fewer edges than Footprint corners is rejected', () => {
  rejectsWith(
    { storeyId, ...kitchen, edges: kitchen.edges.slice(1) },
    { path: ['edges'], message: 'edgesMustMatchFootprintCorners' }
  )
})
