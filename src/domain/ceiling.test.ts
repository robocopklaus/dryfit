import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, coveredBalcony, kitchen, wall } from '../../scripts/sample-data.ts'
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

/** The attic study with the collar-beam ceiling's north-east corner at the given height instead of 2400. */
const atticStudyWithTwistedFace = (height: number) => ({
  ...atticStudy,
  ceiling: [
    atticStudy.ceiling[0],
    [
      [0, 1600, 2400],
      [4200, 1600, 2400],
      [4200, 2000, height],
      [0, 2000, 2400]
    ],
    atticStudy.ceiling[2]
  ]
})

test('a Ceiling face that is not planar is rejected', () => {
  rejectsWith(
    { storeyId, ...atticStudyWithTwistedFace(2450) },
    { path: ['ceiling', 1], message: 'ceilingFacesMustBePlanar' }
  )
})

test('a Ceiling face within 5 mm of planar passes', () => {
  const room = { storeyId, ...atticStudyWithTwistedFace(2402) }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Ceiling face at the Floor is rejected', () => {
  const ceiling = [
    [
      [6000, 0, 0],
      [9200, 0, 0],
      [9200, 2800, 0],
      [6000, 2800, 0]
    ]
  ]

  rejectsWith({ storeyId, ...kitchen, ceiling, fixtures: [] }, { path: ['ceiling', 0], message: 'ceilingFacesTooLow' })
})

test('a Ceiling face reaching outside the Footprint is rejected', () => {
  const northSlope = [
    [0, 2000, 2400],
    [4200, 2000, 2400],
    [4200, 3700, 800],
    [0, 3700, 800]
  ]

  rejectsWith(
    { storeyId, ...atticStudy, ceiling: [atticStudy.ceiling[0], atticStudy.ceiling[1], northSlope] },
    { path: ['ceiling', 2], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

/** The kitchen with its Ceiling reaching the given distance beyond its east Wall. */
const kitchenWithCeilingBeyondEastWall = (distance: number) => ({
  ...kitchen,
  ceiling: [
    [
      [6000, 0, 2450],
      [9200 + distance, 0, 2450],
      [9200 + distance, 2800, 2450],
      [6000, 2800, 2450]
    ]
  ]
})

test('a Ceiling face reaching less than 5 mm outside the Footprint passes', () => {
  const room = { storeyId, ...kitchenWithCeilingBeyondEastWall(4) }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Ceiling face reaching more than 5 mm outside the Footprint is rejected', () => {
  rejectsWith(
    { storeyId, ...kitchenWithCeilingBeyondEastWall(6) },
    { path: ['ceiling', 0], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

test('a non-integer leaves the other values of the Room checked', () => {
  const [beam] = kitchen.fixtures

  rejectsWith(
    { storeyId, ...kitchenWithCeilingBeyondEastWall(6), fixtures: [{ ...beam, lowerEdge: 2200.5 }] },
    { path: ['fixtures', 0, 'lowerEdge'], message: 'Invalid input: expected int, received number' },
    { path: ['ceiling', 0], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

/** A Ceiling face crossing itself seen from above, inside the kitchen. */
const kitchenBowtieFace = [
  [7000, 500, 2450],
  [8000, 1500, 2450],
  [8000, 500, 2450],
  [7000, 1500, 2450]
]

test('a Ceiling face that cannot be used leaves the other faces checked against the Footprint', () => {
  const room = kitchenWithCeilingBeyondEastWall(100)

  rejectsWith(
    { storeyId, ...room, ceiling: [...room.ceiling, kitchenBowtieFace] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' },
    { path: ['ceiling', 0], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

test('a Ceiling face that cannot be used is left out when the other faces are checked for overlap', () => {
  const overlappingFace = [
    [6000, 0, 2450],
    [7000, 0, 2450],
    [7000, 2800, 2450],
    [6000, 2800, 2450]
  ]

  rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, kitchenBowtieFace, overlappingFace] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' },
    { path: ['ceiling', 2], message: 'ceilingFacesMustNotOverlap' }
  )
})

test('a Ceiling face that cannot be used leaves the Walls, Openings and Beams unchecked against the Ceiling', () => {
  const westFace = [
    [6000, 0, 2450],
    [8000, 0, 2450],
    [8000, 2800, 2450],
    [6000, 2800, 2450]
  ]
  // Meant to cover the east part, so the Walls and the Beam there would be reported as not under the Ceiling without it.
  const eastBowtie = [
    [8000, 0, 2450],
    [9200, 2800, 2450],
    [9200, 0, 2450],
    [8000, 2800, 2450]
  ]
  const doorAboveCeiling = {
    kind: 'door',
    edge: 0,
    offset: 100,
    width: 900,
    height: 3000,
    leaf: { kind: 'sliding' }
  }
  const [beam] = kitchen.fixtures
  const eastBeam = {
    ...beam,
    outline: [
      [8500, 0],
      [8700, 0],
      [8700, 2800],
      [8500, 2800]
    ]
  }

  rejectsWith(
    { storeyId, ...kitchen, ceiling: [westFace, eastBowtie], openings: [doorAboveCeiling], fixtures: [eastBeam] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' }
  )
})

test('Ceiling faces overlapping seen from above are rejected', () => {
  const collarBeamCeiling = [
    [0, 1500, 2400],
    [4200, 1500, 2400],
    [4200, 2000, 2400],
    [0, 2000, 2400]
  ]

  rejectsWith(
    { storeyId, ...atticStudy, ceiling: [atticStudy.ceiling[0], collarBeamCeiling, atticStudy.ceiling[2]] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotOverlap' }
  )
})

test('a Wall not under the Ceiling along its whole length is rejected', () => {
  const [south, east, north] = coveredBalcony.edges
  const edges = [south, east, north, wall]

  rejectsWith({ storeyId, ...coveredBalcony, edges }, { path: ['edges', 3], message: 'wallsMustLieUnderCeiling' })
})

const enclosesNoAreaCeilingIssue = {
  path: ['ceiling', 1],
  message: 'ceilingFacesMustEncloseArea'
}

test('a Ceiling face with all corners on one line is rejected', () => {
  const face = [
    [6000, 0, 2450],
    [9200, 0, 2450],
    [7000, 0, 2450]
  ]

  rejectsWith({ storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face] }, enclosesNoAreaCeilingIssue)
})

test('a vertical Ceiling face is rejected', () => {
  const face = [
    [6000, 0, 1000],
    [9200, 0, 1000],
    [9200, 0, 2000],
    [6000, 0, 2000]
  ]

  rejectsWith({ storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face] }, enclosesNoAreaCeilingIssue)
})

test('a Ceiling face crossing itself seen from above is rejected', () => {
  const bowtie = [
    [7000, 500, 2450],
    [8000, 1500, 2450],
    [8000, 500, 2450],
    [7000, 1500, 2450]
  ]

  rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, bowtie] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' }
  )
})

test('a Wall under Ceiling faces wound either way passes', () => {
  const counterclockwiseFace = [
    [2500, -600, 2500],
    [4000, -600, 2500],
    [4000, 0, 2500],
    [2500, 0, 2500]
  ]
  const clockwiseFace = [
    [4000, -600, 2500],
    [4000, 0, 2500],
    [5500, 0, 2500],
    [5500, -600, 2500]
  ]
  const room = { storeyId, ...coveredBalcony, ceiling: [counterclockwiseFace, clockwiseFace] }

  assert.deepEqual(roomSchema.parse(room), room)
})
