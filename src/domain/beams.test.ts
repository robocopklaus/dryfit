import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, kitchen } from '../../scripts/sample-data.ts'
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

test('a Beam with its lower edge at the Floor is rejected', () => {
  const [beam] = kitchen.fixtures

  rejectsWith(
    { storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 0 }] },
    { path: ['fixtures', 0, 'lowerEdge'], message: 'Too small: expected number to be >0' }
  )
})

test('a Beam 1 mm above the Floor passes', () => {
  const [beam] = kitchen.fixtures
  const room = { storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 1 }] }

  assert.deepEqual(roomSchema.parse(room), room)
})

const aboveCeilingBeamIssue = { path: ['fixtures', 0], message: 'beamsMustHangBelowCeiling' }
const uncoveredBeamIssue = {
  path: ['fixtures', 0],
  message: 'beamsMustLieUnderCeiling'
}

test('a Beam reaching more than 5 mm above a flat Ceiling is rejected', () => {
  const [beam] = kitchen.fixtures

  rejectsWith({ storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 2456 }] }, aboveCeilingBeamIssue)
})

test('a Beam reaching less than 5 mm above a flat Ceiling passes', () => {
  const [beam] = kitchen.fixtures
  const room = { storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 2454 }] }

  assert.deepEqual(roomSchema.parse(room), room)
})

/**
 * Four faces fall from 3400 at the kitchen's Walls to a low point of 2000 at (7600, 1400), inside a short Beam with
 * the given lower edge. Above the Beam's outline the Ceiling lies at least 87 mm higher than at the low point.
 */
const beamAroundLowPoint = (lowerEdge: number) => {
  const low = [7600, 1400, 2000]
  const [southWest, southEast, northEast, northWest] = [
    [6000, 0, 3400],
    [9200, 0, 3400],
    [9200, 2800, 3400],
    [6000, 2800, 3400]
  ]
  return {
    ...kitchen,
    ceiling: [
      [southWest, southEast, low],
      [southEast, northEast, low],
      [northEast, northWest, low],
      [northWest, southWest, low]
    ],
    fixtures: [
      {
        kind: 'beam',
        outline: [
          [7500, 1300],
          [7700, 1300],
          [7700, 1500],
          [7500, 1500]
        ],
        lowerEdge
      }
    ]
  }
}

test('a Beam whose low point under a sloped Ceiling lies inside its outline is rejected more than 5 mm above it', () => {
  rejectsWith({ storeyId, ...beamAroundLowPoint(2006) }, aboveCeilingBeamIssue)
})

test('a Beam whose low point under a sloped Ceiling lies inside its outline passes less than 5 mm above it', () => {
  const room = { storeyId, ...beamAroundLowPoint(2004) }

  assert.deepEqual(roomSchema.parse(room), room)
})

/**
 * A flat face at 2100 west of x 7600 and a step down to a face rising east from 2000 at 1 mm per mm, so 5 mm east of
 * the step, where the higher face no longer counts, the Ceiling lies at 2005.
 */
const steppedCeiling = [
  [
    [6000, 0, 2100],
    [7600, 0, 2100],
    [7600, 2800, 2100],
    [6000, 2800, 2100]
  ],
  [
    [7600, 0, 2000],
    [9200, 0, 3600],
    [9200, 2800, 3600],
    [7600, 2800, 2000]
  ]
]

/** A Beam across the step in the Ceiling with the given lower edge. */
const beamAcrossStep = (lowerEdge: number) => ({
  ...kitchen,
  ceiling: steppedCeiling,
  fixtures: [
    {
      kind: 'beam',
      outline: [
        [7400, 1000],
        [7700, 1000],
        [7700, 1500],
        [7400, 1500]
      ],
      lowerEdge
    }
  ]
})

test('a Beam reaching more than 5 mm above the lower side of a step in the Ceiling is rejected', () => {
  rejectsWith({ storeyId, ...beamAcrossStep(2011) }, aboveCeilingBeamIssue)
})

test('a Beam reaching less than 5 mm above the lower side of a step in the Ceiling passes', () => {
  const room = { storeyId, ...beamAcrossStep(2009) }

  assert.deepEqual(roomSchema.parse(room), room)
})

/** A Beam along the balcony's Wall, reaching south to the given y; the balcony's roof ends at y -600. */
const balconyBeam = (south: number) => ({
  kind: 'beam',
  outline: [
    [3000, south],
    [3200, south],
    [3200, 0],
    [3000, 0]
  ],
  lowerEdge: 2200
})

test('a Beam reaching more than 5 mm beyond the Ceiling seen from above is rejected', () => {
  rejectsWith({ storeyId, ...coveredBalcony, fixtures: [balconyBeam(-606)] }, uncoveredBeamIssue)
})

test('a Beam reaching less than 5 mm beyond the Ceiling seen from above passes', () => {
  const room = { storeyId, ...coveredBalcony, fixtures: [balconyBeam(-604)] }

  assert.deepEqual(roomSchema.parse(room), room)
})

const wallIssue = (edge: number) => ({
  path: ['edges', edge],
  message: 'wallsMustLieUnderCeiling'
})

test('a Beam in a Room without Ceiling faces is rejected', () => {
  rejectsWith(
    { storeyId, ...kitchen, ceiling: [] },
    wallIssue(0),
    wallIssue(1),
    wallIssue(2),
    wallIssue(3),
    uncoveredBeamIssue
  )
})

test('a Ceiling that cannot be used leaves the Beams unchecked against it', () => {
  const [beam] = kitchen.fixtures
  const face = [
    [6000, 0, 2450],
    [9200, 0, 2450]
  ]

  rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face], fixtures: [{ ...beam, lowerEdge: 9000 }] },
    { path: ['ceiling', 1], message: 'Too small: expected array to have >=3 items' }
  )
})
