import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import {
  clockwiseFootprint,
  coveredBalcony,
  kitchen,
  kitchenDiner,
  livingRoom,
  openEdge
} from '../../../scripts/sample-data.ts'
import { roomSchema } from '../index.ts'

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
  assert.deepEqual(roomSchema.parse(kitchen), kitchen)
})

test('a rejected Room reports every problem', () => {
  rejectsWith(
    { ...kitchen, footprint: clockwiseFootprint, name: '' },
    { path: ['name'], message: 'nameMustContainLetterOrDigit' },
    clockwiseIssue
  )
})

test('a Room that names its Storey is rejected, as its position in the Home says that', () => {
  rejectsWith(
    { storeyId: '00000000-0000-4000-8000-000000000000', ...kitchen },
    { path: [], message: 'Unrecognized key: "storeyId"' }
  )
})

test('an attic Room with a Ceiling of several sloped and flat faces, a Door, a gable Window, a roof Window and a column passes', () => {
  assert.deepEqual(roomSchema.parse(atticStudy), atticStudy)
})

test('a Room with a Ceiling lowered over part of it passes', () => {
  assert.deepEqual(roomSchema.parse(kitchenDiner), kitchenDiner)
})

test('an attic Room whose Ceiling falls short of its Walls and parts at the ridge, each by less than the Tolerance, passes', () => {
  assert.deepEqual(roomSchema.parse(atticBedroom), atticBedroom)
})

test('a balcony with Railings on its Open edges, a partly covering Ceiling, a Door and two columns passes', () => {
  assert.deepEqual(roomSchema.parse(coveredBalcony), coveredBalcony)
})

test('a terrace with only Open edges and no Ceiling faces passes', () => {
  const room = {
    ...coveredBalcony,
    name: 'Terrace',
    edges: [openEdge, openEdge, openEdge, openEdge],
    ceiling: [],
    openings: [],
    fixtures: []
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('an L-shaped living room with a Door, a Passage, a chimney, a Stair and a Plinth touching the chimney passes', () => {
  assert.deepEqual(roomSchema.parse(livingRoom), livingRoom)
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
    { ...atticStudy, footprint, openings: [{ ...studyDoor, offset: 3000 }] },
    clockwiseIssue,
    aboveCeilingIssue
  )
})

test('a Room whose Floor has a Finish passes, whether or not it says what the Finish is called', () => {
  for (const floorFinish of [{ colour: '#d8b98a' }, { colour: '#d8b98a', description: 'Light oak parquet' }])
    assert.deepEqual(roomSchema.parse({ ...atticStudy, floorFinish }), { ...atticStudy, floorFinish })
})

test('a Finish without a colour is rejected', () => {
  rejectsWith(
    { ...atticStudy, floorFinish: { description: 'Light oak parquet' } },
    { path: ['floorFinish', 'colour'], message: 'Invalid input: expected string, received undefined' }
  )
})

test('a Finish whose colour is other than #rrggbb is rejected with a message key', () => {
  rejectsWith(
    { ...atticStudy, floorFinish: { colour: 'oak' } },
    { path: ['floorFinish', 'colour'], message: 'colourMustBeHexTriplet' }
  )
})

test('a Finish whose description holds no letter or digit is rejected with a message key', () => {
  rejectsWith(
    { ...atticStudy, floorFinish: { colour: '#d8b98a', description: ' – ' } },
    { path: ['floorFinish', 'description'], message: 'descriptionMustContainLetterOrDigit' }
  )
})
