import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  atticStudy,
  clockwiseFootprint,
  coveredBalcony,
  kitchen,
  livingRoom,
  openEdge
} from '../../scripts/sample-data.ts'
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

const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }
const aboveCeilingIssue = { path: ['openings', 0], message: 'openingsMustStayBelowCeiling' }

const [studyDoor] = atticStudy.openings

test('a Room with a Beam above the Floor, touching the Footprint at both ends, passes', () => {
  const room = { storeyId, ...kitchen }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a rejected Room reports every problem', () => {
  rejectsWith(
    { storeyId, ...kitchen, footprint: clockwiseFootprint, name: '' },
    { path: ['name'], message: 'Too small: expected string to have >=1 characters' },
    clockwiseIssue
  )
})

test('an attic Room with a Ceiling of several sloped and flat faces, a Door, a gable Window, a roof Window and a column passes', () => {
  const room = { storeyId, ...atticStudy }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a balcony with Railings on its Open edges, a partly covering Ceiling and a Door passes', () => {
  const room = { storeyId, ...coveredBalcony }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a terrace with only Open edges, no Ceiling faces and a column passes', () => {
  const room = {
    storeyId,
    ...coveredBalcony,
    name: 'Terrace',
    edges: [openEdge, openEdge, openEdge, openEdge],
    ceiling: [],
    openings: [],
    fixtures: [
      {
        kind: 'column',
        outline: [
          [3000, -1000],
          [3200, -1000],
          [3200, -800],
          [3000, -800]
        ]
      }
    ]
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('an L-shaped living room with a Door, a Passage, a chimney and a Stair passes', () => {
  const room = { storeyId, ...livingRoom }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a clockwise Footprint is checked further and reports every problem at once', () => {
  // Reversed, edge 3 is the south knee wall from (4200,0) to (0,0): the Door fits along it but the Ceiling there is 800.
  // The gable Window is left out, as it would land on the north knee wall and reach above the Ceiling too.
  const footprint = [
    [0, 0],
    [0, 3600],
    [4200, 3600],
    [4200, 0]
  ]

  rejectsWith(
    { storeyId, ...atticStudy, footprint, openings: [{ ...studyDoor, offset: 3000 }] },
    clockwiseIssue,
    aboveCeilingIssue
  )
})
