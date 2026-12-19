import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, livingRoom } from '../../../scripts/sample-data.ts'
import { type Room, roomSchema } from '../index.ts'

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

/** The study column moved east beyond the gable, outside the Footprint. */
const columnOutsideStudy = {
  kind: 'column',
  outline: [
    [4300, 1700],
    [4420, 1700],
    [4420, 1860],
    [4300, 1860]
  ]
}

const outsideFootprintIssue = (fixture: number) => ({
  path: ['fixtures', fixture],
  message: 'fixturesMustLieInsideFootprint'
})

test('a Fixture outside the Footprint is rejected', () => {
  rejectsWith({ ...atticStudy, fixtures: [columnOutsideStudy] }, outsideFootprintIssue(0))
})

test('a malformed Fixture leaves the other Fixtures checked', () => {
  const [column] = atticStudy.fixtures
  const beamWithoutLowerEdge = { ...column, kind: 'beam' }

  rejectsWith(
    { ...atticStudy, fixtures: [beamWithoutLowerEdge, columnOutsideStudy] },
    { path: ['fixtures', 0, 'lowerEdge'], message: 'Invalid input: expected number, received undefined' },
    outsideFootprintIssue(1)
  )
})

test('a Fixture other than a Beam with a lower edge is rejected', () => {
  const [chimney, stair] = livingRoom.fixtures

  rejectsWith(
    { ...livingRoom, fixtures: [{ ...chimney, lowerEdge: 0 }, stair] },
    { path: ['fixtures', 0], message: 'Unrecognized key: "lowerEdge"' }
  )
})

test('a Beam outside the Footprint gets only the Footprint error', () => {
  const beam = {
    kind: 'beam',
    outline: [
      [9300, 0],
      [9500, 0],
      [9500, 2800],
      [9300, 2800]
    ],
    lowerEdge: 9000
  }

  rejectsWith({ ...kitchen, fixtures: [beam] }, outsideFootprintIssue(0))
})

test('a Fixture reaching less than 5 mm outside the Footprint passes', () => {
  const [beam] = kitchen.fixtures
  const outline = [
    [7500, -4],
    [7700, -4],
    [7700, 2804],
    [7500, 2804]
  ]
  const room = { ...kitchen, fixtures: [{ ...beam, outline }] }

  assert.deepEqual(roomSchema.parse(room), room)
})

type FixtureKind = Room['fixtures'][number]['kind']

/** Each kind of Fixture with its name in a test's name, a Glossary term capitalised. */
const fixtureKinds: [FixtureKind, string][] = [
  ['chimney', 'chimney'],
  ['column', 'column'],
  ['stair', 'Stair'],
  ['beam', 'Beam'],
  ['plinth', 'Plinth']
]

/** A Fixture of the kind along the balcony's Wall, reaching south to the given y; the balcony's roof ends at y -600. */
const balconyFixture = (kind: FixtureKind, south: number) => ({
  kind,
  outline: [
    [3000, south],
    [3200, south],
    [3200, 0],
    [3000, 0]
  ],
  ...(kind === 'beam' && { lowerEdge: 2200 }),
  ...(kind === 'plinth' && { upperEdge: 1000 })
})

const uncoveredFixtureIssue = { path: ['fixtures', 0], message: 'fixturesMustLieUnderCeiling' }

for (const [kind, name] of fixtureKinds) {
  test(`a ${name} reaching more than 5 mm beyond the Ceiling seen from above is rejected`, () => {
    rejectsWith({ ...coveredBalcony, fixtures: [balconyFixture(kind, -606)] }, uncoveredFixtureIssue)
  })

  test(`a ${name} reaching less than 5 mm beyond the Ceiling seen from above passes`, () => {
    const room = { ...coveredBalcony, fixtures: [balconyFixture(kind, -604)] }

    assert.deepEqual(roomSchema.parse(room), room)
  })
}

const wallIssue = (edge: number) => ({ path: ['edges', edge], message: 'wallsMustLieUnderCeiling' })

test('a Fixture in a Room without Ceiling faces is rejected', () => {
  const [chimney] = livingRoom.fixtures

  rejectsWith(
    { ...livingRoom, ceiling: [], fixtures: [chimney] },
    ...[0, 1, 2, 3, 4, 5].map(wallIssue),
    uncoveredFixtureIssue
  )
})

test('a Footprint that cannot be used leaves the Fixtures unchecked', () => {
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  rejectsWith(
    { ...atticStudy, footprint, fixtures: [columnOutsideStudy] },
    { path: ['footprint'], message: 'Too small: expected array to have >=3 items' }
  )
})

const enclosesNoAreaFixtureIssue = {
  path: ['fixtures', 0, 'outline'],
  message: 'fixturesMustEncloseArea'
}

test('a Fixture with all corners on one line is rejected', () => {
  const column = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2860, 1700],
      [2920, 1700]
    ]
  }

  rejectsWith({ ...atticStudy, fixtures: [column] }, enclosesNoAreaFixtureIssue)
})

test('a Fixture enclosing no area is still checked against the Footprint', () => {
  const column = {
    kind: 'column',
    outline: [
      [10000, 0],
      [10100, 0],
      [10200, 0]
    ]
  }

  rejectsWith({ ...atticStudy, fixtures: [column] }, enclosesNoAreaFixtureIssue, outsideFootprintIssue(0))
})

test('a Fixture crossing itself seen from above is rejected', () => {
  const bowtie = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2920, 1860],
      [2920, 1700],
      [2800, 1860]
    ]
  }

  rejectsWith(
    { ...atticStudy, fixtures: [bowtie] },
    { path: ['fixtures', 0, 'outline'], message: 'fixturesMustNotIntersectThemselves' }
  )
})

test('a clockwise Fixture passes', () => {
  const [column] = atticStudy.fixtures
  const room = {
    ...atticStudy,
    fixtures: [{ ...column, outline: column.outline.toReversed() }]
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

/** A column listed clockwise whose first corner pokes the given depth back across its last edge. */
const columnCrossingItself = (depth: number) => ({
  kind: 'column',
  outline: [
    [2860, 1700 - depth],
    [2860, 1860],
    [2920, 1860],
    [2920, 1700],
    [2500, 1700]
  ]
})

test('a clockwise Fixture crossing itself by less than 5 mm passes', () => {
  const room = { ...atticStudy, fixtures: [columnCrossingItself(4)] }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a clockwise Fixture crossing itself by more than 5 mm is rejected', () => {
  rejectsWith(
    { ...atticStudy, fixtures: [columnCrossingItself(6)] },
    { path: ['fixtures', 0, 'outline'], message: 'fixturesMustNotIntersectThemselves' }
  )
})

test('a Fixture with fewer than three corners is rejected', () => {
  const column = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2920, 1700]
    ]
  }

  rejectsWith(
    { ...atticStudy, fixtures: [column] },
    { path: ['fixtures', 0, 'outline'], message: 'Too small: expected array to have >=3 items' }
  )
})
