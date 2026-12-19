import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen } from '../../../scripts/sample-data.ts'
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

const fitsWithinWallIssue = { path: ['openings', 0], message: 'openingsMustFitWithinWall' }
const aboveCeilingIssue = { path: ['openings', 0], message: 'openingsMustStayBelowCeiling' }

const [studyDoor, studyWindow, studyRoofWindow] = atticStudy.openings

test('a sliding Door passes', () => {
  const slidingDoor = { kind: 'door', edge: 2, offset: 1000, width: 900, height: 2100, leaf: { kind: 'sliding' } }
  const room = { ...kitchen, openings: [slidingDoor] }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('an Opening wider than its Wall is rejected', () => {
  rejectsWith({ ...atticStudy, openings: [{ ...studyDoor, offset: 3000 }, studyWindow] }, fitsWithinWallIssue)
})

test('an Opening with a negative width and height is rejected without being checked against its Wall', () => {
  // Read as it stands, the Passage would span 3500 to 4000 along a Wall 3200 long.
  const passage = { kind: 'passage', edge: 0, offset: 4000, width: -500, height: -100 }

  rejectsWith(
    { ...kitchen, openings: [passage] },
    { path: ['openings', 0, 'width'], message: 'Too small: expected number to be >0' },
    { path: ['openings', 0, 'height'], message: 'Too small: expected number to be >0' }
  )
})

test('an empty Opening is rejected', () => {
  const passage = { kind: 'passage', edge: 0, offset: 1000, width: 0, height: 0 }

  rejectsWith(
    { ...kitchen, openings: [passage] },
    { path: ['openings', 0, 'width'], message: 'Too small: expected number to be >0' },
    { path: ['openings', 0, 'height'], message: 'Too small: expected number to be >0' }
  )
})

test('a Window 1 mm wide and high with its sill at the Floor passes', () => {
  const window = { kind: 'window', edge: 0, offset: 1000, width: 1, sill: 0, height: 1, swing: 'in' }
  const room = { ...kitchen, openings: [window] }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Window with its sill below the Floor is rejected', () => {
  rejectsWith(
    { ...atticStudy, openings: [studyDoor, { ...studyWindow, sill: -1 }] },
    { path: ['openings', 1, 'sill'], message: 'Too small: expected number to be >=0' }
  )
})

test('an Opening referencing a missing edge is rejected', () => {
  rejectsWith(
    { ...atticStudy, openings: [{ ...studyDoor, edge: 7 }, studyWindow] },
    { path: ['openings', 0], message: 'openingsMustReferenceExistingEdge' }
  )
})

test('an Opening on an Open edge is rejected', () => {
  const [balconyDoor] = coveredBalcony.openings

  rejectsWith(
    { ...coveredBalcony, openings: [{ ...balconyDoor, edge: 0 }] },
    { path: ['openings', 0], message: 'openingsMustSitInWall' }
  )
})

test('an Opening reaching above a sloped Ceiling is rejected', () => {
  rejectsWith({ ...atticStudy, openings: [{ ...studyDoor, offset: 2600 }, studyWindow] }, aboveCeilingIssue)
})

test('an Opening reaching less than 5 mm above the Ceiling passes', () => {
  // The lowest Ceiling above the study Door is 2100, where the south slope meets the west gable at y 1300.
  const room = {
    ...atticStudy,
    openings: [{ ...studyDoor, height: 2104 }, studyWindow]
  }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Room with fewer edges than Footprint corners still has its Openings checked', () => {
  const passage = { kind: 'passage', edge: 0, offset: 3000, width: 900, height: 2100 }

  rejectsWith(
    { ...kitchen, edges: kitchen.edges.slice(1), openings: [passage] },
    { path: ['edges'], message: 'edgesMustMatchFootprintCorners' },
    fitsWithinWallIssue
  )
})

test('a malformed Opening leaves the other Openings checked', () => {
  rejectsWith(
    {
      ...atticStudy,
      openings: [
        { ...studyDoor, offset: 3000 },
        { ...studyWindow, sill: 'low' }
      ]
    },
    { path: ['openings', 1, 'sill'], message: 'Invalid input: expected number, received string' },
    fitsWithinWallIssue
  )
})

test('an Opening crossing a valley between two sloped faces is checked at the valley', () => {
  // Both faces fall at 45° to a valley at height 2000 along x 7600, so 5 mm to either side the Ceiling is 2005.
  const ceiling = [
    [
      [6000, 0, 3600],
      [7600, 0, 2000],
      [7600, 2800, 2000],
      [6000, 2800, 3600]
    ],
    [
      [7600, 0, 2000],
      [9200, 0, 3600],
      [9200, 2800, 3600],
      [7600, 2800, 2000]
    ]
  ]
  const passage = { kind: 'passage', edge: 0, offset: 1000, width: 900, height: 2009 }

  rejectsWith({ ...kitchen, ceiling, openings: [passage], fixtures: [] }, aboveCeilingIssue)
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

test('an Opening reaching above the lower side of a step in the Ceiling is rejected', () => {
  const passage = { kind: 'passage', edge: 0, offset: 1500, width: 500, height: 2050 }

  rejectsWith({ ...kitchen, ceiling: steppedCeiling, openings: [passage], fixtures: [] }, aboveCeilingIssue)
})

const wallIssue = (edge: number) => ({
  path: ['edges', edge],
  message: 'wallsMustLieUnderCeiling'
})

test('an Opening in a Wall without a Ceiling above gets only the Wall error', () => {
  const passage = { kind: 'passage', edge: 0, offset: 1000, width: 900, height: 2100 }

  rejectsWith(
    { ...kitchen, ceiling: [], openings: [passage], fixtures: [] },
    wallIssue(0),
    wallIssue(1),
    wallIssue(2),
    wallIssue(3)
  )
})

test('an Opening entering the 5 mm beside a Ceiling face far below it is not rejected', () => {
  // The south slope no longer covers the strip west of the line from (800, 0) to (0, 1600). The Door's top enters the
  // 5 mm beside the slope near y 1589, where the slope lies about 170 mm above it (#156).
  const [southSlope = [], ...otherFaces] = atticStudy.ceiling
  const ceiling = [[[800, 0, 0], ...southSlope.slice(1)], ...otherFaces]
  for (const height of [1900, 2000])
    rejectsWith(
      { ...atticStudy, ceiling, openings: [{ ...studyDoor, height }, studyWindow] },
      { path: ['ceiling', 0], message: 'ceilingFacesMustBePlanar' },
      { path: ['ceiling', 0], message: 'ceilingFacesTooLow' },
      wallIssue(0),
      wallIssue(3)
    )
})

const onlyWindowsIssue = { path: ['openings', 0, 'kind'], message: 'Invalid input: expected "window"' }

test('a Passage in the Ceiling is rejected by its kind alone', () => {
  rejectsWith({ ...atticStudy, openings: [{ ...studyRoofWindow, kind: 'passage' }] }, onlyWindowsIssue)
})

test('a Door in the Ceiling is rejected by every field that does not fit a roof Window', () => {
  rejectsWith(
    { ...atticStudy, openings: [{ ...studyDoor, face: 1 }] },
    onlyWindowsIssue,
    { path: ['openings', 0, 'corners'], message: 'Invalid input: expected array, received undefined' },
    { path: ['openings', 0], message: 'Unrecognized keys: "edge", "offset", "width", "height", "leaf"' }
  )
})

/** The study with only its roof Window, its corners as given. */
const atticStudyWithRoofWindow = (corners: number[][]) => ({
  ...atticStudy,
  openings: [{ ...studyRoofWindow, corners }]
})

test('a roof Window reaching outside its Ceiling face is rejected', () => {
  const corners = [
    [1500, 1300],
    [2280, 1300],
    [2280, 1700],
    [1500, 1700]
  ]

  rejectsWith(atticStudyWithRoofWindow(corners), {
    path: ['openings', 0],
    message: 'roofWindowsMustLieInsideCeilingFace'
  })
})

test('a roof Window referencing a missing Ceiling face is rejected', () => {
  rejectsWith(
    { ...atticStudy, openings: [{ ...studyRoofWindow, face: 3 }] },
    { path: ['openings', 0], message: 'roofWindowsMustReferenceExistingCeilingFace' }
  )
})

/** The study roof Window with its north-east corner moved 100 mm east, so the corners form no rectangle. */
const skewedCorners = [
  [1500, 300],
  [2280, 300],
  [2380, 1300],
  [1500, 1300]
]

test('a roof Window whose corners do not form a rectangle is rejected', () => {
  rejectsWith(atticStudyWithRoofWindow(skewedCorners), {
    path: ['openings', 0],
    message: 'roofWindowsMustBeRectangles'
  })
})

test('a roof Window with a corner less than 5 mm off its rectangle passes', () => {
  const corners = [
    [1500, 300],
    [2280, 300],
    [2284, 1300],
    [1500, 1300]
  ]
  const room = atticStudyWithRoofWindow(corners)

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a roof Window in a Ceiling face that cannot be used is not checked against that face', () => {
  const flatFace = [
    [0, 0, 800],
    [4200, 0, 800],
    [2000, 0, 800]
  ]

  rejectsWith(
    { ...atticStudy, ceiling: [flatFace, ...atticStudy.ceiling.slice(1)], openings: [studyRoofWindow] },
    { path: ['ceiling', 0], message: 'ceilingFacesMustEncloseArea' }
  )
})

test('a Footprint that cannot be used leaves the roof Windows checked', () => {
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  rejectsWith(
    { ...atticStudyWithRoofWindow(skewedCorners), footprint },
    { path: ['footprint'], message: 'Too small: expected array to have >=3 items' },
    { path: ['openings', 0], message: 'roofWindowsMustBeRectangles' }
  )
})
