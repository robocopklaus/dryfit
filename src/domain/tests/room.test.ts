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
import { readingCorner, sideboards } from '../../../scripts/sample-furnishings.ts'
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

const chosenFurnishingIssue = { path: ['chosenFurnishing'], message: 'chosenFurnishingMustNameFurnishing' }

test('a Room whose Chosen Furnishing names one of its Furnishings, in the same case or another, passes', () => {
  for (const chosenFurnishing of ['Sideboards', 'sideboards']) {
    const room = { ...atticStudy, chosenFurnishing, furnishings: [readingCorner, sideboards] }
    assert.deepEqual(roomSchema.parse(room), room)
  }
})

test('a Chosen Furnishing that names none of the Room’s Furnishings is rejected, also where the Room has none', () => {
  rejectsWith({ ...atticStudy, chosenFurnishing: 'Sofa', furnishings: [sideboards] }, chosenFurnishingIssue)
  rejectsWith({ ...kitchenDiner, chosenFurnishing: 'Sofa' }, chosenFurnishingIssue)
})

test('a Chosen Furnishing that names no Furnishing is reported along with an issue in a Piece', () => {
  const [sideboard] = sideboards.pieces
  const inPiece = ['furnishings', 0, 'pieces', 0]

  rejectsWith(
    { ...atticStudy, chosenFurnishing: 'Sofa', furnishings: [{ ...sideboards, pieces: [{ ...sideboard, edge: 4 }] }] },
    chosenFurnishingIssue,
    { path: [...inPiece, 'edge'], message: 'piecesMustReferenceExistingEdge' }
  )
  rejectsWith(
    {
      ...atticStudy,
      chosenFurnishing: 'Sofa',
      furnishings: [{ ...sideboards, pieces: [{ ...sideboard, offset: -1 }] }]
    },
    { path: [...inPiece, 'offset'], message: 'Too small: expected number to be >=0' },
    chosenFurnishingIssue
  )
})

/** The issue of a text given as a number. */
const notText = (...path: PropertyKey[]): Issue => ({
  path,
  message: 'Invalid input: expected string, received number'
})

test('a Chosen Furnishing is not checked where it, the Furnishings or the Name of one cannot be read', () => {
  rejectsWith({ ...atticStudy, chosenFurnishing: 5, furnishings: [sideboards] }, notText('chosenFurnishing'))
  rejectsWith(
    { ...atticStudy, chosenFurnishing: 'Sofa', furnishings: 5 },
    { path: ['furnishings'], message: 'Invalid input: expected array, received number' }
  )
  rejectsWith(
    { ...atticStudy, chosenFurnishing: 'Sofa', furnishings: [sideboards, { ...readingCorner, name: 5 }] },
    notText('furnishings', 1, 'name')
  )
})
