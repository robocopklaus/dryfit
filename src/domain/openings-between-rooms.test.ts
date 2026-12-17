import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../scripts/sample-attic.ts'
import { coveredBalcony, livingRoom, openEdge } from '../../scripts/sample-data.ts'
import { sampleHome } from '../../scripts/sample-home.ts'
import { counterpartOf, type Room, wholeHomeSchema } from './index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the whole Home is rejected with exactly these issues. */
const rejectsWith = (home: unknown, ...issues: Issue[]): void => {
  const { error } = wholeHomeSchema.safeParse(home)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

const isAccepted = (home: unknown): boolean => wholeHomeSchema.safeParse(home).success

/** The sample Home with each listed Room's fields changed as given, the rest kept. */
const withRooms = (...changes: [Room, object][]): unknown => ({
  ...sampleHome,
  storeys: sampleHome.storeys.map(storey => ({
    ...storey,
    rooms: storey.rooms.map(room => ({ ...room, ...changes.find(([changed]) => changed.name === room.name)?.[1] }))
  }))
})

const [studyDoor, studyWindow, studyRoofWindow] = atticStudy.openings
const [gableWindow, bedroomWindow] = atticBedroom.openings
const [balconyDoor] = coveredBalcony.openings
const [livingRoomDoor, livingRoomDoubleDoor] = livingRoom.openings

const studyWindowPath = ['storeys', 2, 'rooms', 0, 'openings', 1]
const inBothRoomsIssues: Issue[] = [
  { path: studyWindowPath, message: 'openingsMustAppearInBothRooms' },
  { path: ['storeys', 2, 'rooms', 1, 'openings', 1], message: 'openingsMustAppearInBothRooms' }
]

/** The sample Home with the Bedroom's Window to the Study changed as given. */
const withBedroomWindow = (change: object): unknown =>
  withRooms([atticBedroom, { openings: [gableWindow, { ...bedroomWindow, ...change }] }])

/** The sample Home with the Bedroom moved by `dx` and `dy` millimetres, with these Openings. */
const withBedroomMoved = (dx: number, dy: number, openings: unknown[]): unknown =>
  withRooms([
    atticBedroom,
    {
      footprint: atticBedroom.footprint.map(([x, y]) => [x + dx, y + dy]),
      ceiling: atticBedroom.ceiling.map(face => face.map(([x, y, height]) => [x + dx, y + dy, height])),
      openings
    }
  ])

test('an Opening in a Wall between two Rooms of a Storey that appears in only one of them is rejected on it', () => {
  assert.ok(isAccepted(sampleHome))
  rejectsWith(withRooms([atticBedroom, { openings: [gableWindow] }]), {
    path: studyWindowPath,
    message: 'openingsMustAppearInBothRooms'
  })
})

test("an Opening's counterpart is found in the Room whose Wall it faces, and none in an outer Wall", () => {
  const groundFloor = [coveredBalcony, livingRoom]

  assert.deepEqual(counterpartOf(groundFloor, coveredBalcony, balconyDoor), {
    room: livingRoom,
    opening: livingRoomDoor,
    wall: [
      [0, 0],
      [6000, 0]
    ]
  })
  assert.equal(counterpartOf(groundFloor, livingRoom, livingRoomDoubleDoor), undefined)
})

test('a counterpart may lie within the Tolerance of the Opening, not beyond it', () => {
  assert.ok(isAccepted(withBedroomWindow({ offset: 1404 })))
  rejectsWith(withBedroomWindow({ offset: 1406 }), ...inBothRoomsIssues)
})

test('an Opening and its counterpart may lie across a gap, and one facing a Wall over 1000 mm away needs none', () => {
  assert.ok(isAccepted(withBedroomMoved(300, 0, atticBedroom.openings)))
  assert.ok(isAccepted(withBedroomMoved(1100, 0, [gableWindow])))
  rejectsWith(withBedroomMoved(900, 0, [gableWindow]), {
    path: studyWindowPath,
    message: 'openingsMustAppearInBothRooms'
  })
})

test("a counterpart of another kind or Leaf, or whose hinge side or swing is the Opening's own, is rejected on both", () => {
  const doorIssues: Issue[] = [
    { path: ['storeys', 1, 'rooms', 1, 'openings', 0], message: 'openingsMustAppearInBothRooms' },
    { path: ['storeys', 1, 'rooms', 2, 'openings', 0], message: 'openingsMustAppearInBothRooms' }
  ]
  for (const door of [
    { kind: 'passage', edge: 0, offset: 3600, width: 900, height: 2100 },
    { ...livingRoomDoor, leaf: { kind: 'sliding' } },
    { ...livingRoomDoor, leaf: { kind: 'hinged', hinge: 'right', swing: 'in' } },
    { ...livingRoomDoor, leaf: { kind: 'hinged', hinge: 'left', swing: 'out' } }
  ])
    rejectsWith(withRooms([livingRoom, { openings: [door, livingRoomDoubleDoor] }]), ...doorIssues)
  rejectsWith(
    withRooms(
      [atticStudy, { openings: [studyDoor, { ...studyWindow, swing: 'in' }, studyRoofWindow] }],
      [atticBedroom, { openings: [gableWindow, { ...bedroomWindow, swing: 'in' }] }]
    ),
    ...inBothRoomsIssues
  )
})

test('fixed glazing has only fixed glazing as its counterpart: one facing a Window that swings is rejected on both', () => {
  for (const swing of ['in', 'out']) {
    rejectsWith(withBedroomWindow({ swing }), ...inBothRoomsIssues)
    rejectsWith(
      withRooms([atticStudy, { openings: [studyDoor, { ...studyWindow, swing }, studyRoofWindow] }]),
      ...inBothRoomsIssues
    )
  }
})

test('two sliding Doors are counterparts', () => {
  const leaf = { kind: 'sliding' }

  assert.ok(
    isAccepted(
      withRooms(
        [coveredBalcony, { openings: [{ ...balconyDoor, leaf }] }],
        [livingRoom, { openings: [{ ...livingRoomDoor, leaf }, livingRoomDoubleDoor] }]
      )
    )
  )
})

/** The sample Home with the Study's Window sloping up to 1300 mm, and the Bedroom's with these heights. */
const withSlopedWindows = (height: number, farHeight: number): unknown =>
  withRooms(
    [atticStudy, { openings: [studyDoor, { ...studyWindow, farHeight: 1300 }, studyRoofWindow] }],
    [atticBedroom, { openings: [gableWindow, { ...bedroomWindow, height, farHeight }] }]
  )

test("a sloped Window's counterpart has its near and far heights swapped", () => {
  assert.ok(isAccepted(withSlopedWindows(1300, 1100)))
  rejectsWith(withSlopedWindows(1100, 1300), ...inBothRoomsIssues)
})

test('an Opening facing the Wall of another Room over only part of its width is rejected', () => {
  rejectsWith(withBedroomMoved(0, 2000, [gableWindow]), {
    path: studyWindowPath,
    message: 'openingsMustLieWithinFacedWall'
  })
})

/**
 * The sample Home with the Balcony, without its Door, ending at `x` in the east, so that its Wall reaches `x` along the
 * Living room's Door to it, which runs from 3600 to 4500.
 */
const withBalconyEndingAt = (x: number): unknown =>
  withRooms([
    coveredBalcony,
    {
      footprint: [
        [2500, -1500],
        [x, -1500],
        [x, 0],
        [2500, 0]
      ],
      ceiling: [
        [
          [2500, -600, 2500],
          [x, -600, 2500],
          [x, 0, 2500],
          [2500, 0, 2500]
        ]
      ],
      openings: [],
      fixtures: coveredBalcony.fixtures.slice(0, 1)
    }
  ])

const livingRoomDoorIssue = (message: string): Issue => ({ path: ['storeys', 1, 'rooms', 2, 'openings', 0], message })

test('an Opening must lie within the Wall it faces to within the Tolerance', () => {
  rejectsWith(withBalconyEndingAt(4496), livingRoomDoorIssue('openingsMustAppearInBothRooms'))
  rejectsWith(withBalconyEndingAt(4494), livingRoomDoorIssue('openingsMustLieWithinFacedWall'))
})

test('an Opening faces a Wall beginning more than the Tolerance in from its side, not one within it', () => {
  assert.ok(isAccepted(withBalconyEndingAt(3604)))
  rejectsWith(withBalconyEndingAt(3606), livingRoomDoorIssue('openingsMustLieWithinFacedWall'))
})

test("an Opening facing a terrace's Open edge needs no counterpart", () => {
  const terrace = { name: 'Terrace', edges: atticBedroom.edges.map(() => openEdge), ceiling: [], openings: [] }

  assert.ok(isAccepted(withRooms([atticBedroom, terrace])))
})
