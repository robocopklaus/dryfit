import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { z } from 'zod'
import { db } from '../db.ts'
import { atticStudy, clockwiseFootprint, coveredBalcony, kitchen, livingRoom, openEdge, wall } from './sample-data.ts'
import { deleteHome, loadHome, loadRoom, saveHome, saveRoom, saveStorey } from './index.ts'

after(() => db.$client.end())

/** Saves the test Home with its ground floor Storey and returns the Storey's id. */
const saveTestStorey = async (): Promise<string> => {
  const homeId = await saveHome({ name: 'Test home' })
  return saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
}

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues, each custom one reporting a message key (CODING_STANDARDS.md). */
const rejectsWith = (room: unknown, ...issues: Issue[]) =>
  assert.rejects(saveRoom(room), error => {
    assert.ok(error instanceof z.ZodError)
    assert.deepEqual(
      error.issues.map(({ path, message }) => ({ path, message })),
      issues
    )
    for (const { code, message } of error.issues) if (code === 'custom') assert.match(message, /^[a-z][a-zA-Z0-9]*$/)
    return true
  })

const intersectsItselfIssue = { path: ['footprint'], message: 'footprintMustNotIntersectItself' }
const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }
const fitsWithinWallIssue = { path: ['openings', 0], message: 'openingsMustFitWithinWall' }
const aboveCeilingIssue = { path: ['openings', 0], message: 'openingsMustStayBelowCeiling' }

const [studyDoor, studyWindow, studyRoofWindow] = atticStudy.openings

test('a saved Room with a Beam above the Floor, touching the Footprint at both ends, loads back identical', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })

  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('saving a Room with an existing id replaces it', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })
  const pantry = { id, storeyId, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(pantry), id)
  assert.deepEqual(await loadRoom(id), pantry)
})

test('saving a Room with an unknown id is rejected and writes nothing', async () => {
  const storeyId = await saveTestStorey()
  const id = randomUUID()

  await assert.rejects(saveRoom({ id, storeyId, ...kitchen }), /no Room/)
  assert.equal(await loadRoom(id), undefined)
})

test('a self-intersecting Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [0, 0],
    [4200, 3600],
    [4200, 0],
    [0, 3600]
  ]

  await rejectsWith({ storeyId, ...atticStudy, footprint }, intersectsItselfIssue)
})

test('a clockwise Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()

  const footprint = [
    [0, 0],
    [0, 3600],
    [4200, 3600],
    [4200, 0]
  ]

  // Reversed, the study's Openings land on its knee walls and would reach above the Ceiling.
  await rejectsWith({ storeyId, ...atticStudy, footprint, openings: [] }, clockwiseIssue)
})

test('a Footprint with fewer than three corners is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  await rejectsWith(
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

test('a Footprint intersecting itself by less than 5 mm passes', async () => {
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
    storeyId: await saveTestStorey(),
    ...kitchen,
    footprint: footprintPokingThroughWall(4),
    edges,
    ceiling
  }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Footprint intersecting itself by more than 5 mm is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith({ storeyId, ...kitchen, footprint: footprintPokingThroughWall(6) }, intersectsItselfIssue)
})

test('a rejected save reports every problem and leaves the previous version unchanged', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })

  await rejectsWith(
    { id, storeyId, ...kitchen, footprint: clockwiseFootprint, name: '' },
    { path: ['name'], message: 'Too small: expected string to have >=1 characters' },
    clockwiseIssue
  )
  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('a Footprint with an edge shorter than 5 mm is rejected', async () => {
  const storeyId = await saveTestStorey()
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

  await rejectsWith({ storeyId, ...kitchen, footprint: repeatedCorner }, shortEdgeIssue)
  await rejectsWith({ storeyId, ...kitchen, footprint: shortEdge }, shortEdgeIssue)
})

test('a Footprint hiding a loop behind a shallow crossing is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 0],
    [9200, 2800],
    [7000, 2800],
    [7000, -4],
    [6000, -1000]
  ]

  await rejectsWith({ storeyId, ...kitchen, footprint }, intersectsItselfIssue)
})

test('a Footprint winding around a region twice is rejected', async () => {
  const storeyId = await saveTestStorey()
  const pentagram = [
    [7600, 2800],
    [6777, 267],
    [8931, 1833],
    [6269, 1833],
    [8423, 267]
  ]

  await rejectsWith({ storeyId, ...kitchen, footprint: pentagram }, intersectsItselfIssue)
})

test('a figure-8 Footprint whose edges cross is rejected', async () => {
  const storeyId = await saveTestStorey()
  const figure8 = [
    [6000, 0],
    [9200, 2000],
    [9200, 0],
    [6000, 2800]
  ]

  await rejectsWith({ storeyId, ...kitchen, footprint: figure8 }, intersectsItselfIssue)
})

test('a Footprint with all corners on one line is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 0],
    [7000, 0]
  ]

  await rejectsWith({ storeyId, ...kitchen, footprint }, { path: ['footprint'], message: 'footprintMustEncloseArea' })
})

test('an attic Room with a Ceiling of several sloped and flat faces, a Door, a gable Window, a roof Window and a column loads back identical', async () => {
  const room = { storeyId: await saveTestStorey(), ...atticStudy }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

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

test('a Ceiling face that is not planar is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudyWithTwistedFace(2450) },
    { path: ['ceiling', 1], message: 'ceilingFacesMustBePlanar' }
  )
})

test('a Ceiling face within 5 mm of planar passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...atticStudyWithTwistedFace(2402) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Ceiling face at the Floor is rejected', async () => {
  const storeyId = await saveTestStorey()
  const ceiling = [
    [
      [6000, 0, 0],
      [9200, 0, 0],
      [9200, 2800, 0],
      [6000, 2800, 0]
    ]
  ]

  await rejectsWith(
    { storeyId, ...kitchen, ceiling, fixtures: [] },
    { path: ['ceiling', 0], message: 'ceilingFacesTooLow' }
  )
})

test('a Ceiling face reaching outside the Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()
  const northSlope = [
    [0, 2000, 2400],
    [4200, 2000, 2400],
    [4200, 3700, 800],
    [0, 3700, 800]
  ]

  await rejectsWith(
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

test('a Ceiling face reaching less than 5 mm outside the Footprint passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...kitchenWithCeilingBeyondEastWall(4) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Ceiling face reaching more than 5 mm outside the Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...kitchenWithCeilingBeyondEastWall(6) },
    { path: ['ceiling', 0], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

test('a non-integer leaves the other values of the Room checked', async () => {
  const storeyId = await saveTestStorey()
  const [beam] = kitchen.fixtures

  await rejectsWith(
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

test('a Ceiling face that cannot be used leaves the other faces checked against the Footprint', async () => {
  const storeyId = await saveTestStorey()
  const room = kitchenWithCeilingBeyondEastWall(100)

  await rejectsWith(
    { storeyId, ...room, ceiling: [...room.ceiling, kitchenBowtieFace] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' },
    { path: ['ceiling', 0], message: 'ceilingFacesMustLieInsideFootprint' }
  )
})

test('a Ceiling face that cannot be used is left out when the other faces are checked for overlap', async () => {
  const storeyId = await saveTestStorey()
  const overlappingFace = [
    [6000, 0, 2450],
    [7000, 0, 2450],
    [7000, 2800, 2450],
    [6000, 2800, 2450]
  ]

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, kitchenBowtieFace, overlappingFace] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' },
    { path: ['ceiling', 2], message: 'ceilingFacesMustNotOverlap' }
  )
})

test('a Ceiling face that cannot be used leaves the Walls, Openings and Beams unchecked against the Ceiling', async () => {
  const storeyId = await saveTestStorey()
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

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [westFace, eastBowtie], openings: [doorAboveCeiling], fixtures: [eastBeam] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' }
  )
})

test('Ceiling faces overlapping seen from above are rejected', async () => {
  const storeyId = await saveTestStorey()
  const collarBeamCeiling = [
    [0, 1500, 2400],
    [4200, 1500, 2400],
    [4200, 2000, 2400],
    [0, 2000, 2400]
  ]

  await rejectsWith(
    { storeyId, ...atticStudy, ceiling: [atticStudy.ceiling[0], collarBeamCeiling, atticStudy.ceiling[2]] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotOverlap' }
  )
})

test('a balcony with Railings on its Open edges, a partly covering Ceiling and a Door loads back identical', async () => {
  const room = { storeyId: await saveTestStorey(), ...coveredBalcony }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a terrace with only Open edges, no Ceiling faces and a column loads back identical', async () => {
  const room = {
    storeyId: await saveTestStorey(),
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
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Wall not under the Ceiling along its whole length is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [south, east, north] = coveredBalcony.edges
  const edges = [south, east, north, wall]

  await rejectsWith({ storeyId, ...coveredBalcony, edges }, { path: ['edges', 3], message: 'wallsMustLieUnderCeiling' })
})

test('a Railing on a Wall is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [south, east, , west] = coveredBalcony.edges
  const edges = [south, east, { ...wall, railing: 1000 }, west]

  await rejectsWith(
    { storeyId, ...coveredBalcony, edges },
    { path: ['edges', 2], message: 'Unrecognized key: "railing"' }
  )
})

test('a Railing of height 0 is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [, east, house, west] = coveredBalcony.edges
  const edges = [{ ...openEdge, railing: 0 }, east, house, west]

  await rejectsWith(
    { storeyId, ...coveredBalcony, edges },
    { path: ['edges', 0, 'railing'], message: 'Too small: expected number to be >0' }
  )
})

test('a Railing 1 mm high loads back identical', async () => {
  const [, east, house, west] = coveredBalcony.edges
  const edges = [{ ...openEdge, railing: 1 }, east, house, west]
  const room = { storeyId: await saveTestStorey(), ...coveredBalcony, edges }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Room with fewer edges than Footprint corners is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...kitchen, edges: kitchen.edges.slice(1) },
    { path: ['edges'], message: 'edgesMustMatchFootprintCorners' }
  )
})

const enclosesNoAreaCeilingIssue = {
  path: ['ceiling', 1],
  message: 'ceilingFacesMustEncloseArea'
}

test('a Ceiling face with all corners on one line is rejected', async () => {
  const storeyId = await saveTestStorey()
  const face = [
    [6000, 0, 2450],
    [9200, 0, 2450],
    [7000, 0, 2450]
  ]

  await rejectsWith({ storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face] }, enclosesNoAreaCeilingIssue)
})

test('a vertical Ceiling face is rejected', async () => {
  const storeyId = await saveTestStorey()
  const face = [
    [6000, 0, 1000],
    [9200, 0, 1000],
    [9200, 0, 2000],
    [6000, 0, 2000]
  ]

  await rejectsWith({ storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face] }, enclosesNoAreaCeilingIssue)
})

test('a Ceiling face crossing itself seen from above is rejected', async () => {
  const storeyId = await saveTestStorey()
  const bowtie = [
    [7000, 500, 2450],
    [8000, 1500, 2450],
    [8000, 500, 2450],
    [7000, 1500, 2450]
  ]

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, bowtie] },
    { path: ['ceiling', 1], message: 'ceilingFacesMustNotIntersectThemselves' }
  )
})

test('a Wall under Ceiling faces wound either way passes', async () => {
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
  const room = { storeyId: await saveTestStorey(), ...coveredBalcony, ceiling: [counterclockwiseFace, clockwiseFace] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('an L-shaped living room with a Door, a Passage, a chimney and a Stair loads back identical', async () => {
  const room = { storeyId: await saveTestStorey(), ...livingRoom }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a sliding Door loads back identical', async () => {
  const slidingDoor = { kind: 'door', edge: 2, offset: 1000, width: 900, height: 2100, leaf: { kind: 'sliding' } }
  const room = { storeyId: await saveTestStorey(), ...kitchen, openings: [slidingDoor] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('an Opening wider than its Wall is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, openings: [{ ...studyDoor, offset: 3000 }, studyWindow] },
    fitsWithinWallIssue
  )
})

test('an Opening with a negative width and height is rejected without being checked against its Wall', async () => {
  const storeyId = await saveTestStorey()
  // Read as it stands, the Passage would span 3500 to 4000 along a Wall 3200 long.
  const passage = { kind: 'passage', edge: 0, offset: 4000, width: -500, height: -100 }

  await rejectsWith(
    { storeyId, ...kitchen, openings: [passage] },
    { path: ['openings', 0, 'width'], message: 'Too small: expected number to be >0' },
    { path: ['openings', 0, 'height'], message: 'Too small: expected number to be >0' }
  )
})

test('an empty Opening is rejected', async () => {
  const storeyId = await saveTestStorey()
  const passage = { kind: 'passage', edge: 0, offset: 1000, width: 0, height: 0 }

  await rejectsWith(
    { storeyId, ...kitchen, openings: [passage] },
    { path: ['openings', 0, 'width'], message: 'Too small: expected number to be >0' },
    { path: ['openings', 0, 'height'], message: 'Too small: expected number to be >0' }
  )
})

test('a Window 1 mm wide and high with its sill at the Floor loads back identical', async () => {
  const window = { kind: 'window', edge: 0, offset: 1000, width: 1, sill: 0, height: 1, swing: 'in' }
  const room = { storeyId: await saveTestStorey(), ...kitchen, openings: [window] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Window with its sill below the Floor is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, openings: [studyDoor, { ...studyWindow, sill: -1 }] },
    { path: ['openings', 1, 'sill'], message: 'Too small: expected number to be >=0' }
  )
})

test('an Opening referencing a missing edge is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, openings: [{ ...studyDoor, edge: 7 }, studyWindow] },
    { path: ['openings', 0], message: 'openingsMustReferenceExistingEdge' }
  )
})

test('an Opening on an Open edge is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [balconyDoor] = coveredBalcony.openings

  await rejectsWith(
    { storeyId, ...coveredBalcony, openings: [{ ...balconyDoor, edge: 0 }] },
    { path: ['openings', 0], message: 'openingsMustSitInWall' }
  )
})

test('an Opening reaching above a sloped Ceiling is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, openings: [{ ...studyDoor, offset: 2600 }, studyWindow] },
    aboveCeilingIssue
  )
})

test('an Opening reaching less than 5 mm above the Ceiling passes', async () => {
  // The lowest Ceiling above the study Door is 2100, where the south slope meets the west gable at y 1300.
  const room = {
    storeyId: await saveTestStorey(),
    ...atticStudy,
    openings: [{ ...studyDoor, height: 2104 }, studyWindow]
  }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a clockwise Footprint is checked further and reports every problem at once', async () => {
  const storeyId = await saveTestStorey()
  // Reversed, edge 3 is the south knee wall from (4200,0) to (0,0): the Door fits along it but the Ceiling there is 800.
  // The gable Window is left out, as it would land on the north knee wall and reach above the Ceiling too.
  const footprint = [
    [0, 0],
    [0, 3600],
    [4200, 3600],
    [4200, 0]
  ]

  await rejectsWith(
    { storeyId, ...atticStudy, footprint, openings: [{ ...studyDoor, offset: 3000 }] },
    clockwiseIssue,
    aboveCeilingIssue
  )
})

test('a Room with fewer edges than Footprint corners still has its Openings checked', async () => {
  const storeyId = await saveTestStorey()
  const passage = { kind: 'passage', edge: 0, offset: 3000, width: 900, height: 2100 }

  await rejectsWith(
    { storeyId, ...kitchen, edges: kitchen.edges.slice(1), openings: [passage] },
    { path: ['edges'], message: 'edgesMustMatchFootprintCorners' },
    fitsWithinWallIssue
  )
})

test('a malformed Opening leaves the other Openings checked', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    {
      storeyId,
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

test('an Opening crossing a valley between two sloped faces is checked at the valley', async () => {
  const storeyId = await saveTestStorey()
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

  await rejectsWith({ storeyId, ...kitchen, ceiling, openings: [passage], fixtures: [] }, aboveCeilingIssue)
})

const wallIssue = (edge: number) => ({
  path: ['edges', edge],
  message: 'wallsMustLieUnderCeiling'
})

test('an Opening in a Wall without a Ceiling above gets only the Wall error', async () => {
  const storeyId = await saveTestStorey()
  const passage = { kind: 'passage', edge: 0, offset: 1000, width: 900, height: 2100 }

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [], openings: [passage], fixtures: [] },
    wallIssue(0),
    wallIssue(1),
    wallIssue(2),
    wallIssue(3)
  )
})

test('a Door or Passage in the Ceiling is rejected with that one error', async () => {
  const storeyId = await saveTestStorey()
  const onlyWindowsIssue = { path: ['openings', 0], message: 'onlyWindowsMaySitInCeiling' }
  const passage = { kind: 'passage', face: 1, corners: studyRoofWindow.corners }

  await rejectsWith({ storeyId, ...atticStudy, openings: [{ ...studyDoor, face: 1 }] }, onlyWindowsIssue)
  await rejectsWith({ storeyId, ...atticStudy, openings: [passage] }, onlyWindowsIssue)
})

/** The study with only its roof Window, its corners as given. */
const atticStudyWithRoofWindow = (corners: number[][]) => ({
  ...atticStudy,
  openings: [{ ...studyRoofWindow, corners }]
})

test('a roof Window reaching outside its Ceiling face is rejected', async () => {
  const storeyId = await saveTestStorey()
  const corners = [
    [1500, 1300],
    [2280, 1300],
    [2280, 1700],
    [1500, 1700]
  ]

  await rejectsWith(
    { storeyId, ...atticStudyWithRoofWindow(corners) },
    { path: ['openings', 0], message: 'roofWindowsMustLieInsideCeilingFace' }
  )
})

test('a roof Window referencing a missing Ceiling face is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, openings: [{ ...studyRoofWindow, face: 3 }] },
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

test('a roof Window whose corners do not form a rectangle is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudyWithRoofWindow(skewedCorners) },
    { path: ['openings', 0], message: 'roofWindowsMustBeRectangles' }
  )
})

test('a roof Window with a corner less than 5 mm off its rectangle passes', async () => {
  const corners = [
    [1500, 300],
    [2280, 300],
    [2284, 1300],
    [1500, 1300]
  ]
  const room = { storeyId: await saveTestStorey(), ...atticStudyWithRoofWindow(corners) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a roof Window in a Ceiling face that cannot be used is not checked against that face', async () => {
  const storeyId = await saveTestStorey()
  const flatFace = [
    [0, 0, 800],
    [4200, 0, 800],
    [2000, 0, 800]
  ]

  await rejectsWith(
    { storeyId, ...atticStudy, ceiling: [flatFace, ...atticStudy.ceiling.slice(1)], openings: [studyRoofWindow] },
    { path: ['ceiling', 0], message: 'ceilingFacesMustEncloseArea' }
  )
})

test('a Footprint that cannot be used leaves the roof Windows checked', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  await rejectsWith(
    { storeyId, ...atticStudyWithRoofWindow(skewedCorners), footprint },
    { path: ['footprint'], message: 'Too small: expected array to have >=3 items' },
    { path: ['openings', 0], message: 'roofWindowsMustBeRectangles' }
  )
})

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

test('a Fixture outside the Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith({ storeyId, ...atticStudy, fixtures: [columnOutsideStudy] }, outsideFootprintIssue(0))
})

test('a malformed Fixture leaves the other Fixtures checked', async () => {
  const storeyId = await saveTestStorey()
  const [column] = atticStudy.fixtures
  const beamWithoutLowerEdge = { ...column, kind: 'beam' }

  await rejectsWith(
    { storeyId, ...atticStudy, fixtures: [beamWithoutLowerEdge, columnOutsideStudy] },
    { path: ['fixtures', 0, 'lowerEdge'], message: 'Invalid input: expected number, received undefined' },
    outsideFootprintIssue(1)
  )
})

test('a Fixture other than a Beam with a lower edge is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [chimney, stair] = livingRoom.fixtures

  await rejectsWith(
    { storeyId, ...livingRoom, fixtures: [{ ...chimney, lowerEdge: 0 }, stair] },
    { path: ['fixtures', 0], message: 'Unrecognized key: "lowerEdge"' }
  )
})

test('a Beam with its lower edge at the Floor is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [beam] = kitchen.fixtures

  await rejectsWith(
    { storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 0 }] },
    { path: ['fixtures', 0, 'lowerEdge'], message: 'Too small: expected number to be >0' }
  )
})

test('a Beam 1 mm above the Floor loads back identical', async () => {
  const [beam] = kitchen.fixtures
  const room = { storeyId: await saveTestStorey(), ...kitchen, fixtures: [{ ...beam, lowerEdge: 1 }] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

const aboveCeilingBeamIssue = { path: ['fixtures', 0], message: 'beamsMustHangBelowCeiling' }
const uncoveredBeamIssue = {
  path: ['fixtures', 0],
  message: 'beamsMustLieUnderCeiling'
}

test('a Beam reaching more than 5 mm above a flat Ceiling is rejected', async () => {
  const storeyId = await saveTestStorey()
  const [beam] = kitchen.fixtures

  await rejectsWith({ storeyId, ...kitchen, fixtures: [{ ...beam, lowerEdge: 2456 }] }, aboveCeilingBeamIssue)
})

test('a Beam reaching less than 5 mm above a flat Ceiling passes', async () => {
  const [beam] = kitchen.fixtures
  const room = { storeyId: await saveTestStorey(), ...kitchen, fixtures: [{ ...beam, lowerEdge: 2454 }] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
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

test('a Beam whose low point under a sloped Ceiling lies inside its outline is rejected more than 5 mm above it', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith({ storeyId, ...beamAroundLowPoint(2006) }, aboveCeilingBeamIssue)
})

test('a Beam whose low point under a sloped Ceiling lies inside its outline passes less than 5 mm above it', async () => {
  const room = { storeyId: await saveTestStorey(), ...beamAroundLowPoint(2004) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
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

test('a Beam reaching more than 5 mm above the lower side of a step in the Ceiling is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith({ storeyId, ...beamAcrossStep(2011) }, aboveCeilingBeamIssue)
})

test('a Beam reaching less than 5 mm above the lower side of a step in the Ceiling passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...beamAcrossStep(2009) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('an Opening reaching above the lower side of a step in the Ceiling is rejected', async () => {
  const storeyId = await saveTestStorey()
  const passage = { kind: 'passage', edge: 0, offset: 1500, width: 500, height: 2050 }

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: steppedCeiling, openings: [passage], fixtures: [] },
    aboveCeilingIssue
  )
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

test('a Beam reaching more than 5 mm beyond the Ceiling seen from above is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith({ storeyId, ...coveredBalcony, fixtures: [balconyBeam(-606)] }, uncoveredBeamIssue)
})

test('a Beam reaching less than 5 mm beyond the Ceiling seen from above passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...coveredBalcony, fixtures: [balconyBeam(-604)] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Beam in a Room without Ceiling faces is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [] },
    wallIssue(0),
    wallIssue(1),
    wallIssue(2),
    wallIssue(3),
    uncoveredBeamIssue
  )
})

test('a Beam outside the Footprint gets only the Footprint error', async () => {
  const storeyId = await saveTestStorey()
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

  await rejectsWith({ storeyId, ...kitchen, fixtures: [beam] }, outsideFootprintIssue(0))
})

test('a Ceiling that cannot be used leaves the Beams unchecked against it', async () => {
  const storeyId = await saveTestStorey()
  const [beam] = kitchen.fixtures
  const face = [
    [6000, 0, 2450],
    [9200, 0, 2450]
  ]

  await rejectsWith(
    { storeyId, ...kitchen, ceiling: [...kitchen.ceiling, face], fixtures: [{ ...beam, lowerEdge: 9000 }] },
    { path: ['ceiling', 1], message: 'Too small: expected array to have >=3 items' }
  )
})

test('a Fixture reaching less than 5 mm outside the Footprint passes', async () => {
  const [beam] = kitchen.fixtures
  const outline = [
    [7500, -4],
    [7700, -4],
    [7700, 2804],
    [7500, 2804]
  ]
  const room = { storeyId: await saveTestStorey(), ...kitchen, fixtures: [{ ...beam, outline }] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Footprint that cannot be used leaves the Fixtures unchecked', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [0, 0],
    [4200, 0]
  ]

  await rejectsWith(
    { storeyId, ...atticStudy, footprint, fixtures: [columnOutsideStudy] },
    { path: ['footprint'], message: 'Too small: expected array to have >=3 items' }
  )
})

const enclosesNoAreaFixtureIssue = {
  path: ['fixtures', 0, 'outline'],
  message: 'fixturesMustEncloseArea'
}

test('a Fixture with all corners on one line is rejected', async () => {
  const storeyId = await saveTestStorey()
  const column = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2860, 1700],
      [2920, 1700]
    ]
  }

  await rejectsWith({ storeyId, ...atticStudy, fixtures: [column] }, enclosesNoAreaFixtureIssue)
})

test('a Fixture enclosing no area is still checked against the Footprint', async () => {
  const storeyId = await saveTestStorey()
  const column = {
    kind: 'column',
    outline: [
      [10000, 0],
      [10100, 0],
      [10200, 0]
    ]
  }

  await rejectsWith(
    { storeyId, ...atticStudy, fixtures: [column] },
    enclosesNoAreaFixtureIssue,
    outsideFootprintIssue(0)
  )
})

test('a Fixture crossing itself seen from above is rejected', async () => {
  const storeyId = await saveTestStorey()
  const bowtie = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2920, 1860],
      [2920, 1700],
      [2800, 1860]
    ]
  }

  await rejectsWith(
    { storeyId, ...atticStudy, fixtures: [bowtie] },
    { path: ['fixtures', 0, 'outline'], message: 'fixturesMustNotIntersectThemselves' }
  )
})

test('a clockwise Fixture passes', async () => {
  const [column] = atticStudy.fixtures
  const room = {
    storeyId: await saveTestStorey(),
    ...atticStudy,
    fixtures: [{ ...column, outline: column.outline.toReversed() }]
  }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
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

test('a clockwise Fixture crossing itself by less than 5 mm passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...atticStudy, fixtures: [columnCrossingItself(4)] }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a clockwise Fixture crossing itself by more than 5 mm is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsWith(
    { storeyId, ...atticStudy, fixtures: [columnCrossingItself(6)] },
    { path: ['fixtures', 0, 'outline'], message: 'fixturesMustNotIntersectThemselves' }
  )
})

test('a Fixture with fewer than three corners is rejected', async () => {
  const storeyId = await saveTestStorey()
  const column = {
    kind: 'column',
    outline: [
      [2800, 1700],
      [2920, 1700]
    ]
  }

  await rejectsWith(
    { storeyId, ...atticStudy, fixtures: [column] },
    { path: ['fixtures', 0, 'outline'], message: 'Too small: expected array to have >=3 items' }
  )
})

test('a Home loads with its Storeys ordered by elevation and each Room under its Storey', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const attic = { homeId, name: 'Attic', elevation: 2800 }
  const groundFloor = { homeId, name: 'Ground floor', elevation: 0 }
  const cellar = { homeId, name: 'Cellar', elevation: -2600 }
  const atticId = await saveStorey(attic)
  const groundFloorId = await saveStorey(groundFloor)
  const cellarId = await saveStorey(cellar)
  const study = { storeyId: atticId, ...atticStudy }
  const living = { storeyId: groundFloorId, ...livingRoom }
  const kitchenRoom = { storeyId: groundFloorId, ...kitchen }
  const balcony = { storeyId: groundFloorId, ...coveredBalcony }
  const studyId = await saveRoom(study)
  const livingId = await saveRoom(living)
  const kitchenId = await saveRoom(kitchenRoom)
  const balconyId = await saveRoom(balcony)

  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [
      { id: cellarId, ...cellar, rooms: [] },
      {
        id: groundFloorId,
        ...groundFloor,
        rooms: [
          { id: balconyId, ...balcony },
          { id: kitchenId, ...kitchenRoom },
          { id: livingId, ...living }
        ]
      },
      { id: atticId, ...attic, rooms: [{ id: studyId, ...study }] }
    ]
  })
})

test('after deleting a Home, neither it nor any of its Rooms loads', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const groundFloorId = await saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
  const atticId = await saveStorey({ homeId, name: 'Attic', elevation: 2800 })
  const roomIds = [
    await saveRoom({ storeyId: groundFloorId, ...kitchen }),
    await saveRoom({ storeyId: atticId, ...atticStudy })
  ]

  await deleteHome(homeId)

  assert.equal(await loadHome(homeId), undefined)
  for (const id of roomIds) assert.equal(await loadRoom(id), undefined)
})

test('a rejected save of a new Room writes nothing', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storey = { homeId, name: 'Ground floor', elevation: 0 }
  const storeyId = await saveStorey(storey)

  await rejectsWith({ storeyId, ...kitchen, footprint: clockwiseFootprint }, clockwiseIssue)
  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [{ id: storeyId, ...storey, rooms: [] }]
  })
})

test('deleting a Home with an unknown id is rejected', async () => {
  await assert.rejects(deleteHome(randomUUID()), /no Home/)
})
