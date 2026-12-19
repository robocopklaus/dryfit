import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { kitchen, livingRoom } from '../../../scripts/sample-data.ts'
import { generateRooms } from '../../../scripts/generate-rooms.ts'
import { type Room, roomSchema, type Surface, surfacesOf } from '../index.ts'

type Point3 = Surface['corners'][number]

const isBefore = (corner: Point3, other: Point3): boolean => {
  const i = corner.findIndex((value, axis) => value !== other[axis])
  return i >= 0 && (corner[i] ?? 0) < (other[i] ?? 0)
}

/** The polygon starting at its least corner by x, then y, then height, as where it starts does not change it. */
const fromLeast = (polygon: Point3[]): Point3[] => {
  const least = polygon.reduce(
    (leastSoFar, corner, i) => (isBefore(corner, polygon[leastSoFar] ?? corner) ? i : leastSoFar),
    0
  )
  return [...polygon.slice(least), ...polygon.slice(0, least)]
}

/** The Room's Fixture surfaces, each polygon starting at its least corner. */
const fixturesOf = (room: Room): Surface[] =>
  surfacesOf(room)
    .filter(surface => surface.term === 'fixture')
    .map(({ term, corners, holes }) => ({ term, corners: fromLeast(corners), holes: holes.map(fromLeast) }))

test('a Beam is a prism from its lower edge up to the Ceiling, its sides facing out and the space beneath it free', () => {
  assert.deepEqual(fixturesOf(kitchen), [
    {
      term: 'fixture',
      corners: [
        [7500, 0, 2200],
        [7500, 2800, 2200],
        [7700, 2800, 2200],
        [7700, 0, 2200]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [7500, 0, 2200],
        [7700, 0, 2200],
        [7700, 0, 2450],
        [7500, 0, 2450]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [7700, 0, 2200],
        [7700, 2800, 2200],
        [7700, 2800, 2450],
        [7700, 0, 2450]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [7500, 2800, 2200],
        [7500, 2800, 2450],
        [7700, 2800, 2450],
        [7700, 2800, 2200]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [7500, 0, 2200],
        [7500, 0, 2450],
        [7500, 2800, 2450],
        [7500, 2800, 2200]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [7500, 0, 2450],
        [7700, 0, 2450],
        [7700, 2800, 2450],
        [7500, 2800, 2450]
      ],
      holes: []
    }
  ])
})

test('a Plinth is a prism from the Floor up to its upper edge with a flat top, its sides facing out', () => {
  const [, , plinth] = livingRoom.fixtures

  assert.deepEqual(fixturesOf({ ...livingRoom, fixtures: [plinth] }), [
    {
      term: 'fixture',
      corners: [
        [1900, 2400, 0],
        [1900, 2900, 0],
        [2600, 2900, 0],
        [2600, 2400, 0]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [1900, 2400, 0],
        [2600, 2400, 0],
        [2600, 2400, 1200],
        [1900, 2400, 1200]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [2600, 2400, 0],
        [2600, 2900, 0],
        [2600, 2900, 1200],
        [2600, 2400, 1200]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [1900, 2900, 0],
        [1900, 2900, 1200],
        [2600, 2900, 1200],
        [2600, 2900, 0]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [1900, 2400, 0],
        [1900, 2400, 1200],
        [1900, 2900, 1200],
        [1900, 2900, 0]
      ],
      holes: []
    },
    {
      term: 'fixture',
      corners: [
        [1900, 2400, 1200],
        [2600, 2400, 1200],
        [2600, 2900, 1200],
        [1900, 2900, 1200]
      ],
      holes: []
    }
  ])
})

const byXThenY = ([ax, ay]: [number, number], [bx, by]: [number, number]): number => ax - bx || ay - by

test("every accepted Plinth's top lies at its upper edge, over its outline", () => {
  const plinths = generateRooms(2000, 1)
    .flatMap(room => roomSchema.safeParse(room).data ?? [])
    .flatMap(room => room.fixtures.flatMap(fixture => (fixture.kind === 'plinth' ? [{ room, fixture }] : [])))
  assert.ok(plinths.length > 50, String(plinths.length))
  for (const { room, fixture } of plinths) {
    const top = fixturesOf({ ...room, fixtures: [fixture] })
      .map(({ corners }) => corners)
      .filter(corners => corners.every(([, , z]) => z === fixture.upperEdge))
    assert.deepEqual(
      top.map(corners => corners.map(([x, y]): [number, number] => [x, y]).toSorted(byXThenY)),
      [fixture.outline.toSorted(byXThenY)],
      JSON.stringify(fixture)
    )
  }
})

/** The heights each of the Room's Fixture surfaces reaches, from its lowest to its highest. */
const heightsOfFixtures = (room: Room): number[][] =>
  fixturesOf(room).map(({ corners }) => [...new Set(corners.map(([, , z]) => z))].toSorted((a, b) => a - b))

/** The heights of a box's surfaces from the Floor up to the height: its bottom, its four sides and its top. */
const floorToCeiling = (height: number): number[][] => [
  [0],
  [0, height],
  [0, height],
  [0, height],
  [0, height],
  [height]
]

test('a column, a chimney and a Stair are prisms from the Floor up to the Ceiling', () => {
  const [chimney, stair] = livingRoom.fixtures

  assert.deepEqual(heightsOfFixtures(atticStudy), floorToCeiling(2400))
  assert.deepEqual(heightsOfFixtures({ ...livingRoom, fixtures: [chimney] }), floorToCeiling(2500))
  assert.deepEqual(heightsOfFixtures({ ...livingRoom, fixtures: [stair] }), floorToCeiling(2500))
})

test("a Fixture beyond the Ceiling, saved before every Fixture had to lie under it, reaches up to the nearest face's plane, extended no more than the Tolerance above the face's highest corner", () => {
  // The column stands north of the south slope, which rises 1 mm per mm northward from 800 at the Wall to 2400.
  const [southSlope = []] = atticStudy.ceiling
  const room: Room = { ...atticStudy, ceiling: [southSlope] }

  assert.deepEqual(heightsOfFixtures(room), [[0], [0, 2405], [0, 2405], [0, 2405], [0, 2405], [2405]])
  assert.deepEqual(fixturesOf(room).at(-1)?.corners, [
    [2800, 1700, 2405],
    [2920, 1700, 2405],
    [2920, 1860, 2405],
    [2800, 1860, 2405]
  ])
})

test('in a Room without Ceiling faces, a Fixture is its outline on the Floor', () => {
  assert.deepEqual(fixturesOf({ ...kitchen, ceiling: [] }), [
    {
      term: 'fixture',
      corners: [
        [7500, 0, 0],
        [7700, 0, 0],
        [7700, 2800, 0],
        [7500, 2800, 0]
      ],
      holes: []
    }
  ])
})

/** The surfaces in an order that ignores the order they come in. */
const sorted = (surfaces: Surface[]): string[] => surfaces.map(surface => JSON.stringify(surface)).toSorted()

test('a Fixture whose outline runs clockwise shows the same prism, facing out', () => {
  const fixtures = kitchen.fixtures.map(fixture => ({ ...fixture, outline: fixture.outline.toReversed() }))

  assert.deepEqual(sorted(fixturesOf({ ...kitchen, fixtures })), sorted(fixturesOf(kitchen)))
})

test('a Fixture reaching up to 5 mm beyond the Ceiling beside where two faces meet takes each face where a Wall would', () => {
  // The column reaches 3 mm beyond the east Wall's edge, alongside both the south slope and the flat face north of it.
  const column: Room['fixtures'][number] = {
    kind: 'column',
    outline: [
      [4100, 1500],
      [4203, 1500],
      [4203, 1700],
      [4100, 1700]
    ]
  }
  const heights = fixturesOf({ ...atticStudy, fixtures: [column] }).flatMap(({ corners }) =>
    corners.map(([, , z]) => z)
  )

  // The south slope reaches 2400 where it meets the flat face at y 1600, and up to 2405 within the Tolerance beyond.
  assert.ok(Math.max(...heights) <= 2405, String(Math.max(...heights)))
})
