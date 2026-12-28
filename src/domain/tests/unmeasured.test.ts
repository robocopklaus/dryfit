import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import {
  type Fixture,
  hasUnmeasuredPart,
  hasUnmeasuredSizeOnPlan,
  isFloorAreaUnmeasured,
  roomSchema
} from '../index.ts'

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

test('a Room whose Footprint is Unmeasured passes', () => {
  const room = { ...kitchen, isFootprintMeasured: false }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Room whose Footprint is marked measured is rejected, as a measured Footprint leaves the mark out', () => {
  rejectsWith(
    { ...kitchen, isFootprintMeasured: true },
    { path: ['isFootprintMeasured'], message: 'Invalid input: expected false' }
  )
})

const [studyDoor, studyWindow, studyRoofWindow] = atticStudy.openings

test('a Room with an Unmeasured Door and Window passes', () => {
  const room = {
    ...atticStudy,
    openings: [{ ...studyDoor, isMeasured: false }, { ...studyWindow, isMeasured: false }, studyRoofWindow]
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('an Opening in a Wall marked measured is rejected', () => {
  rejectsWith(
    { ...atticStudy, openings: [{ ...studyDoor, isMeasured: true }, studyWindow, studyRoofWindow] },
    { path: ['openings', 0, 'isMeasured'], message: 'Invalid input: expected false' }
  )
})

test('a Window in a Wall marked measured is rejected', () => {
  rejectsWith(
    { ...atticStudy, openings: [studyDoor, { ...studyWindow, isMeasured: true }, studyRoofWindow] },
    { path: ['openings', 1, 'isMeasured'], message: 'Invalid input: expected false' }
  )
})

test('a roof Window cannot carry the mark of a Footprint', () => {
  rejectsWith(
    { ...atticStudy, openings: [studyDoor, studyWindow, { ...studyRoofWindow, isFootprintMeasured: false }] },
    { path: ['openings', 2], message: 'Unrecognized key: "isFootprintMeasured"' }
  )
})

test('an Unmeasured roof Window is rejected, as the mark shows nowhere yet', () => {
  rejectsWith(
    { ...atticStudy, openings: [studyDoor, studyWindow, { ...studyRoofWindow, isMeasured: false }] },
    { path: ['openings', 2], message: 'Unrecognized key: "isMeasured"' }
  )
})

test('Rooms with an Unmeasured chimney, Stair, Plinth and Beam pass', () => {
  for (const room of [livingRoom, kitchen]) {
    const unmeasuredFixtures = { ...room, fixtures: room.fixtures.map(fixture => ({ ...fixture, isMeasured: false })) }

    assert.deepEqual(roomSchema.parse(unmeasuredFixtures), unmeasuredFixtures)
  }
})

test('a Fixture marked measured is rejected', () => {
  const [beam] = kitchen.fixtures

  rejectsWith(
    { ...kitchen, fixtures: [{ ...beam, isMeasured: true }] },
    { path: ['fixtures', 0, 'isMeasured'], message: 'Invalid input: expected false' }
  )
})

test('a Ceiling face cannot be marked Unmeasured, as a face is a bare list of corners', () => {
  const [face] = atticStudy.ceiling

  rejectsWith(
    { ...atticStudy, ceiling: [{ corners: face, isMeasured: false }, ...atticStudy.ceiling.slice(1)] },
    { path: ['ceiling', 0], message: 'Invalid input: expected array, received object' }
  )
})

test('an Unmeasured Footprint or Plinth makes the Floor area Unmeasured', () => {
  // The "Kitchen-diner"'s Footprint, and the "Living room"'s tiled stove.
  assert.equal(isFloorAreaUnmeasured(kitchenDiner), true)
  assert.equal(isFloorAreaUnmeasured(livingRoom), true)
})

test('the Floor area of a Room whose parts are all measured is not Unmeasured', () => {
  assert.equal(isFloorAreaUnmeasured(kitchen), false)
  assert.equal(isFloorAreaUnmeasured(coveredBalcony), false)
})

test('an Unmeasured Beam alone leaves the Floor area measured, as it covers no Floor', () => {
  const [beam] = kitchen.fixtures

  assert.equal(isFloorAreaUnmeasured({ ...kitchen, fixtures: [{ ...beam, isMeasured: false }] }), false)
})

test('a Room holds something Unmeasured with only its Footprint, only an Opening or only a Fixture not measured', () => {
  const [beam] = kitchen.fixtures

  assert.equal(hasUnmeasuredPart({ ...kitchen, isFootprintMeasured: false }), true)
  assert.equal(
    hasUnmeasuredPart({ ...atticStudy, openings: [studyDoor, { ...studyWindow, isMeasured: false }, studyRoofWindow] }),
    true
  )
  // No size on the Plan reads ≈ for a Beam.
  assert.equal(hasUnmeasuredPart({ ...kitchen, fixtures: [{ ...beam, isMeasured: false }] }), true)
})

test('a Room whose parts are all measured holds nothing Unmeasured, a roof Window, which takes no mark, included', () => {
  assert.deepEqual([kitchen, coveredBalcony, atticStudy].map(hasUnmeasuredPart), [false, false, false])
})

test('a Room with an Unmeasured part shows a size on the Plan that reads ≈, and one whose parts are all measured none', () => {
  assert.deepEqual([kitchenDiner, livingRoom, kitchen, coveredBalcony].map(hasUnmeasuredSizeOnPlan), [
    true,
    true,
    false,
    false
  ])
})

test('an Unmeasured Beam shows no size on the Plan, as the Plan shows none of its edge lengths', () => {
  const [beam] = kitchen.fixtures

  assert.equal(hasUnmeasuredSizeOnPlan({ ...kitchen, fixtures: [{ ...beam, isMeasured: false }] }), false)
})

test('an Unmeasured Stair standing free shows its edge lengths on the Plan with ≈', () => {
  const stair: Fixture = {
    kind: 'stair',
    outline: [
      [6500, 500],
      [7000, 500],
      [7000, 1500],
      [6500, 1500]
    ],
    isMeasured: false
  }

  assert.equal(hasUnmeasuredSizeOnPlan({ ...kitchen, fixtures: [...kitchen.fixtures, stair] }), true)
})
