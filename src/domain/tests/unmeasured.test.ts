import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import { type Fixture, hasUnmeasuredSizeOnPlan, roomSchema, unmeasuredSizesOf } from '../index.ts'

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

test("an Unmeasured Footprint makes its edge lengths, its Stretches and its Floor area Unmeasured, but not its Openings' widths", () => {
  assert.deepEqual(unmeasuredSizesOf(kitchenDiner), {
    isEdgeLengthUnmeasured: true,
    isOpeningWidthUnmeasured: [false],
    // Both beside the sliding Door on edge 0.
    isStretchLengthUnmeasured: [[true, true], [], [], []],
    isFixtureEdgeLengthUnmeasured: [],
    isFloorAreaUnmeasured: true
  })
})

test('an Unmeasured Door makes its width and the Stretches beside it Unmeasured, and an Unmeasured Plinth its edge lengths and the Floor area', () => {
  assert.deepEqual(unmeasuredSizesOf(livingRoom), {
    isEdgeLengthUnmeasured: false,
    // The Door to the balcony on edge 0, then the Door of two Leaves on edge 4.
    isOpeningWidthUnmeasured: [false, true],
    isStretchLengthUnmeasured: [[false, false], [], [], [], [true, true], []],
    // The chimney, the Stair and the tiled stove.
    isFixtureEdgeLengthUnmeasured: [false, false, true],
    isFloorAreaUnmeasured: true
  })
})

test('a Room whose parts are all measured has no Unmeasured size', () => {
  for (const room of [kitchen, coveredBalcony]) {
    const sizes = unmeasuredSizesOf(room)

    assert.equal(sizes.isEdgeLengthUnmeasured, false)
    assert.equal(sizes.isFloorAreaUnmeasured, false)
    assert.ok(
      ![
        ...sizes.isOpeningWidthUnmeasured,
        ...sizes.isStretchLengthUnmeasured.flat(),
        ...sizes.isFixtureEdgeLengthUnmeasured
      ].some(Boolean)
    )
  }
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
