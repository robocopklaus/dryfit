import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy, lightOak, oak, sageGreenPaint, whitePaint } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom, openEdge, wall } from '../../../scripts/sample-data.ts'
import { sampleHome } from '../../../scripts/sample-home.ts'
import {
  finishDescriptionsOf,
  partsWithoutFinishOf,
  type Room,
  roomSchema,
  type SavedRoom,
  type Surface,
  surfacesInHome,
  surfacesOf
} from '../index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues. */
const rejectsWith = (room: unknown, ...issues: Issue[]): void => {
  const { error } = roomSchema.safeParse(room)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

/** A place in a Room that takes a Finish. */
interface FinishPlace {
  path: PropertyKey[]
  /** The Study with the Finish there. */
  studyWith: (finish: unknown) => object
}

const finishPlaces: FinishPlace[] = [
  { path: ['floorFinish'], studyWith: floorFinish => ({ ...atticStudy, floorFinish }) },
  { path: ['wallFinish'], studyWith: wallFinish => ({ ...atticStudy, wallFinish }) },
  { path: ['ceilingFinish'], studyWith: ceilingFinish => ({ ...atticStudy, ceilingFinish }) },
  {
    path: ['edges', 3, 'finish'],
    studyWith: finish => ({ ...atticStudy, edges: [wall, wall, wall, { kind: 'wall', finish }] })
  },
  {
    path: ['fixtures', 0, 'finish'],
    studyWith: finish => ({ ...atticStudy, fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish })) })
  }
]

test('a Floor, all Walls, a single Wall, the Ceiling and a Fixture each take a Finish, whether or not it says what it is called', () => {
  for (const { studyWith } of finishPlaces)
    for (const finish of [lightOak, { colour: lightOak.colour }])
      assert.deepEqual(roomSchema.parse(studyWith(finish)), studyWith(finish))
})

test('a Finish without a colour is rejected wherever it lies', () => {
  for (const { path, studyWith } of finishPlaces)
    rejectsWith(studyWith({ description: lightOak.description }), {
      path: [...path, 'colour'],
      message: 'Invalid input: expected string, received undefined'
    })
})

test('a Finish whose colour is other than #rrggbb is rejected with a message key wherever it lies', () => {
  for (const { path, studyWith } of finishPlaces)
    rejectsWith(studyWith({ ...lightOak, colour: 'oak' }), {
      path: [...path, 'colour'],
      message: 'colourMustBeHexTriplet'
    })
})

test('a Finish whose description holds no letter or digit is rejected with a message key wherever it lies', () => {
  for (const { path, studyWith } of finishPlaces)
    rejectsWith(studyWith({ ...lightOak, description: ' – ' }), {
      path: [...path, 'description'],
      message: 'descriptionMustContainLetterOrDigit'
    })
})

test('a Finish no surface shows is accepted, for the Walls of a Room without one and for the Ceiling of one open to the sky', () => {
  const terrace = {
    ...coveredBalcony,
    name: 'Terrace',
    edges: [openEdge, openEdge, openEdge, openEdge],
    ceiling: [],
    openings: [],
    fixtures: [],
    wallFinish: whitePaint,
    ceilingFinish: whitePaint
  }
  assert.deepEqual(roomSchema.parse(terrace), terrace)
})

test('a Finish with an issue hides no other issue of its Room, as no criterion reads it', () => {
  const [column] = atticStudy.fixtures
  assert.ok(column)
  const finish = { colour: 'oak' }
  rejectsWith(
    {
      ...atticStudy,
      // The Door sits in the edge that is open.
      edges: [{ kind: 'wall', finish }, wall, wall, openEdge],
      fixtures: [{ ...column, finish, outline: column.outline.map(([x, y]) => [x + 5000, y]) }]
    },
    { path: ['edges', 0, 'finish', 'colour'], message: 'colourMustBeHexTriplet' },
    { path: ['fixtures', 0, 'finish', 'colour'], message: 'colourMustBeHexTriplet' },
    { path: ['openings', 0], message: 'openingsMustSitInWall' },
    { path: ['fixtures', 0], message: 'fixturesMustLieInsideFootprint' }
  )
})

test('a Finish on an Open edge is rejected', () => {
  const [front, ...others] = coveredBalcony.edges
  rejectsWith(
    { ...coveredBalcony, edges: [{ ...front, finish: lightOak }, ...others] },
    { path: ['edges', 0], message: 'Unrecognized key: "finish"' }
  )
})

/** The colour of each surface of the term, in order. */
const coloursOf = (surfaces: Surface[], term: Surface['term']): Surface['colour'][] =>
  surfaces.filter(surface => surface.term === term).map(({ colour }) => colour)

/** The Room's surfaces, alone and in its Home's frame. */
const surfacesBothWays = (room: Room): Surface[][] => {
  const saved: SavedRoom = { id: '', slug: '', ...room, furnishings: [] }
  return [surfacesOf(room), surfacesInHome({ id: '', slug: '', name: 'Storey', elevation: 2800, rooms: [saved] })]
}

/** The Study with every Finish it may take, its gable Wall's own among them. */
const finishedStudy: Room = {
  ...atticStudy,
  floorFinish: lightOak,
  wallFinish: whitePaint,
  ceilingFinish: whitePaint,
  edges: [wall, wall, wall, { kind: 'wall', finish: sageGreenPaint }],
  fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish: oak }))
}

test("each surface of a Room shows its Finish's colour, a Wall with a Finish of its own that one's, alone and in the Home's frame", () => {
  for (const surfaces of surfacesBothWays(finishedStudy)) {
    assert.deepEqual(coloursOf(surfaces, 'floor'), ['#d8b98a'])
    assert.deepEqual(coloursOf(surfaces, 'wall'), ['#ffffff', '#ffffff', '#ffffff', '#a3b18a'])
    assert.deepEqual(coloursOf(surfaces, 'ceiling'), ['#ffffff', '#ffffff', '#ffffff'])
    // The column's underside, its four sides and its top, under the flat face alone.
    assert.deepEqual(coloursOf(surfaces, 'fixture'), Array(6).fill('#b08d57'))
  }
})

test("a stepped Ceiling shows its Finish's colour on every face and on the step between them", () => {
  for (const surfaces of surfacesBothWays({ ...kitchenDiner, ceilingFinish: whitePaint }))
    assert.deepEqual(coloursOf(surfaces, 'ceiling'), ['#ffffff', '#ffffff', '#ffffff'])
})

test("a Fixture shows its own Finish's colour alone, never another's or the Walls'", () => {
  const [chimney, stair, stove] = livingRoom.fixtures
  assert.ok(chimney && stair && stove)
  const surfaces = surfacesOf({
    ...livingRoom,
    wallFinish: whitePaint,
    ceilingFinish: whitePaint,
    fixtures: [chimney, stair, { ...stove, finish: oak }]
  })
  // An underside, four sides and a top each.
  assert.deepEqual(coloursOf(surfaces, 'fixture'), [...Array(12).fill(undefined), ...Array(6).fill('#b08d57')])
})

test('a Railing shows no colour of a Finish', () => {
  const balcony = { ...coveredBalcony, floorFinish: lightOak, wallFinish: whitePaint, ceilingFinish: whitePaint }
  for (const surfaces of surfacesBothWays(balcony)) {
    assert.deepEqual(coloursOf(surfaces, 'wall'), ['#ffffff'])
    assert.deepEqual(coloursOf(surfaces, 'railing'), [undefined, undefined, undefined])
  }
})

test('no surface shows a colour in a Room without a Finish', () => {
  for (const room of [atticStudy, coveredBalcony, kitchen, kitchenDiner, livingRoom])
    for (const surface of surfacesOf(room)) assert.ok(!('colour' in surface))
})

test("a Room's Finishes are called what its Floor, its Walls, its Ceiling and its Fixtures say, each description once, in the order of the edges and the Fixtures", () => {
  assert.deepEqual(finishDescriptionsOf(finishedStudy), {
    floor: ['Light oak parquet'],
    walls: ['White paint', 'Sage green paint'],
    ceiling: ['White paint'],
    fixtures: ['Oak']
  })
  const [chimney, stair, stove] = livingRoom.fixtures
  assert.ok(chimney && stair && stove)
  const { walls, fixtures } = finishDescriptionsOf({
    ...livingRoom,
    edges: [{ kind: 'wall', finish: sageGreenPaint }, wall, { kind: 'wall', finish: sageGreenPaint }, wall, wall, wall],
    wallFinish: whitePaint,
    fixtures: [
      { ...chimney, finish: whitePaint },
      { ...stair, finish: oak },
      { ...stove, finish: whitePaint }
    ]
  })
  assert.deepEqual(walls, ['Sage green paint', 'White paint'])
  assert.deepEqual(fixtures, ['White paint', 'Oak'])
})

test('a Finish without a description and one no surface shows are not called anything', () => {
  const none = { floor: [], walls: [], ceiling: [], fixtures: [] }
  assert.deepEqual(finishDescriptionsOf(atticStudy), none)
  const { colour } = whitePaint
  assert.deepEqual(finishDescriptionsOf({ ...atticStudy, floorFinish: { colour }, ceilingFinish: { colour } }), none)
  // Every Wall has a Finish of its own, one without a description, so none takes the one for all Walls.
  const edges = atticStudy.edges.map((): Room['edges'][number] => ({ kind: 'wall', finish: { colour } }))
  assert.deepEqual(finishDescriptionsOf({ ...atticStudy, edges, wallFinish: whitePaint }), none)
  // Open edges alone and no Ceiling.
  const terrace = { ...coveredBalcony, edges: [openEdge, openEdge, openEdge, openEdge], ceiling: [], fixtures: [] }
  assert.deepEqual(finishDescriptionsOf({ ...terrace, wallFinish: whitePaint, ceilingFinish: whitePaint }), none)
})

/** The sample Home's Room with the Name, with the Finishes it has there. */
const sampleRoomNamed = (name: string): Room => {
  const room = sampleHome.storeys.flatMap(({ rooms }) => rooms).find(other => other.name === name)
  assert.ok(room)
  return room
}

test('a Room lacks a Finish on its Floor and its Ceiling where they have none, and on its Walls where any has neither its own nor the one for all', () => {
  assert.deepEqual(partsWithoutFinishOf(sampleRoomNamed('Study')), [])
  assert.deepEqual(partsWithoutFinishOf(atticBedroom), ['floor', 'walls', 'ceiling'])
  // One of the Kitchen's Walls has a Finish of its own.
  assert.deepEqual(partsWithoutFinishOf(sampleRoomNamed('Kitchen')), ['walls', 'ceiling'])
})

test('a Room lacks no Finish on Walls or a Ceiling it does not have, nor on a Fixture', () => {
  const openEdges = coveredBalcony.edges.map(() => openEdge)
  assert.deepEqual(partsWithoutFinishOf({ ...coveredBalcony, edges: openEdges }), ['floor', 'ceiling'])
  assert.deepEqual(partsWithoutFinishOf({ ...coveredBalcony, ceiling: [] }), ['floor', 'walls'])
  assert.deepEqual(partsWithoutFinishOf({ ...finishedStudy, fixtures: atticStudy.fixtures }), [])
})
