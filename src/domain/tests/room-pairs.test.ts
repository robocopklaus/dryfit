import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomFrom } from '../../../scripts/generate-rooms.ts'
import { wall } from '../../../scripts/sample-data.ts'
import { wholeHomeSchema } from '../index.ts'

type Point = [number, number]

/** A Room with a flat Ceiling at 2500 mm and every edge a Wall. */
const room = (name: string, footprint: Point[], openings: object[]): object => ({
  name,
  footprint,
  edges: footprint.map(() => wall),
  ceiling: [footprint.map(([x, y]) => [x, y, 2500])],
  openings,
  fixtures: []
})

/** A Home of one Storey holding the West Room and the East Room, in that order. */
const homeOf = (west: object, east: object): unknown => ({
  name: 'Home',
  storeys: [{ name: 'Ground floor', elevation: 0, rooms: [west, east] }]
})

interface Issue {
  path: PropertyKey[]
  message: string
}

const issuesOf = (home: unknown): Issue[] =>
  wholeHomeSchema.safeParse(home).error?.issues.map(({ path, message }) => ({ path, message })) ?? []

/** Asserts the Home is rejected with exactly these issues, or accepted without any. */
const reportsExactly = (home: unknown, ...issues: Issue[]): void => assert.deepEqual(issuesOf(home), issues)

const door = (edge: number, offset: number, width: number): object => ({
  kind: 'door',
  edge,
  offset,
  width,
  height: 2000,
  leaf: { kind: 'sliding' }
})

/** A square Room whose edge 1 runs from (3000, 0) to (3000, 3600). */
const squareWest = (openings: object[]): object =>
  room(
    'West',
    [
      [0, 0],
      [3000, 0],
      [3000, 3600],
      [0, 3600]
    ],
    openings
  )

/** East's edge 3 runs from (3300, 3600) to (3600, 0), 300–600 mm from West's edge 1 at x = 3000. */
const slantedEast = (openings: object[]): object =>
  room(
    'East',
    [
      [3600, 0],
      [6000, 0],
      [6000, 3600],
      [3300, 3600]
    ],
    openings
  )

/** The issues of West's and East's first Openings when neither has a counterpart. */
const inBothRoomsIssues: Issue[] = [0, 1].map(i => ({
  path: ['storeys', 0, 'rooms', i, 'openings', 0],
  message: 'openingsMustAppearInBothRooms'
}))

test('an Opening and its counterpart on slanted Walls coincide square to either Wall', () => {
  const west = squareWest([door(1, 1600, 900)])

  reportsExactly(homeOf(west, slantedEast([door(3, 1104, 903)])))
  reportsExactly(homeOf(west, slantedEast([door(3, 1071, 897)])))
  // Square to West, moved along East's Wall so that each corner lies 3.99 mm from its match on West's, and 5.98 mm.
  reportsExactly(homeOf(west, slantedEast([door(3, 1108, 903)])))
  reportsExactly(homeOf(west, slantedEast([door(3, 1110, 903)])), ...inBothRoomsIssues)
})

/** A Door of 1200 mm with two Leaves, the near one `split` wide, at the offset along the edge. */
const doubleDoor = (edge: number, offset: number, split: number, swing: string): object => ({
  kind: 'door',
  edge,
  offset,
  width: 1200,
  height: 2000,
  leaf: { kind: 'double', swing, split }
})

/** A square Room whose edge 3 runs from (3200, 3600) to (3200, 0), 200 mm east of West's edge 1 at x = 3000. */
const squareEast = (openings: object[]): object =>
  room(
    'East',
    [
      [3200, 0],
      [6000, 0],
      [6000, 3600],
      [3200, 3600]
    ],
    openings
  )

test('a Door with two Leaves has one as its counterpart, swinging the other way, its Leaves meeting at the same point', () => {
  // West's Door runs from y = 1600 to 2800, its Leaves meeting at y = 2400; East's runs from 2800 to 1600.
  const west = squareWest([doubleDoor(1, 1600, 800, 'in')])

  reportsExactly(homeOf(west, squareEast([doubleDoor(3, 800, 400, 'out')])))
  reportsExactly(homeOf(squareWest([doubleDoor(1, 1600, 600, 'in')]), squareEast([doubleDoor(3, 800, 600, 'out')])))
  // East's Leaves meet 4 mm from West's, and 6 mm.
  reportsExactly(homeOf(west, squareEast([doubleDoor(3, 800, 404, 'out')])))
  reportsExactly(homeOf(west, squareEast([doubleDoor(3, 800, 406, 'out')])), ...inBothRoomsIssues)
  // 800 + 400 mm on both sides, seen from each Room, swinging the same way, and with one or no hinged Leaf.
  for (const counterpart of [
    doubleDoor(3, 800, 800, 'out'),
    doubleDoor(3, 800, 400, 'in'),
    { ...door(3, 800, 1200), leaf: { kind: 'hinged', hinge: 'left', swing: 'out' } },
    door(3, 800, 1200)
  ])
    reportsExactly(homeOf(west, squareEast([counterpart])), ...inBothRoomsIssues)
})

/** West's edge 1 runs from (3000, 100) to (3000, 3600); projected onto East's edge 3, its start lies 3463 mm along it. */
const shortWest = (openings: object[]): object =>
  room(
    'West',
    [
      [0, 100],
      [3000, 100],
      [3000, 3600],
      [0, 3600]
    ],
    openings
  )

test('an Opening lies within the Wall it faces when it does projected onto either Wall', () => {
  // East's Door ends 3.85 mm beyond West's Wall projected onto it, and 5.85 mm.
  reportsExactly(homeOf(shortWest([door(1, -4, 897)]), slantedEast([door(3, 2616, 900)])))
  reportsExactly(homeOf(shortWest([]), slantedEast([door(3, 2618, 900)])), {
    path: ['storeys', 0, 'rooms', 1, 'openings', 0],
    message: 'openingsMustLieWithinFacedWall'
  })
})

/** The length of West's Wall, much longer than any Opening, so only Coincide decides. */
const wallLength = 3000

/** How far along the line from `from` to `to` the point lies, projected onto it. */
const alongLine = ([x, y]: Point, [fromX, fromY]: Point, [toX, toY]: Point): number =>
  ((x - fromX) * (toX - fromX) + (y - fromY) * (toY - fromY)) / Math.hypot(toX - fromX, toY - fromY)

interface RoomPair {
  home: unknown
  /** How many millimetres the counterpart's offset and width are off in all, before rounding. */
  noise: number
}

/**
 * Generates Homes of two Rooms, West and East, whose shared Walls stand at 0–10° to each other and at most 700 mm apart
 * at the Opening: an Opening in West's edge 1 and its counterpart in East's edge 3, its Leaf mirrored, placed square to
 * either Wall with noise of up to 20 mm on its offset and width.
 */
const generateRoomPairs = (count: number, seed: number): RoomPair[] => {
  const random = randomFrom(seed)
  const between = (low: number, high: number): number => low + random() * (high - low)
  const integer = (low: number, high: number): number => Math.round(between(low, high))
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)]
  return Array.from({ length: count }, () => {
    const width = integer(600, 1200)
    const offset = integer(800, wallLength - 800 - width)
    const middle = offset + width / 2
    const slope = Math.tan((between(-10, 10) * Math.PI) / 180)
    const distance = between(Math.abs(slope) * Math.max(middle, wallLength - middle), 700)
    const [start, end]: Point[] = [
      [Math.round(3000 + distance - slope * middle), 0],
      [Math.round(3000 + distance + slope * (wallLength - middle)), wallLength]
    ]
    const isSquareToEast = random() < 0.5
    /** How far along East's Wall the point at `y` on West's lies, placed square to either Wall. */
    const alongEast = (y: number): number =>
      isSquareToEast
        ? alongLine([3000, y], end, start)
        : (Math.hypot(end[0] - start[0], wallLength) * (wallLength - y)) / wallLength
    const [near, far] = [alongEast(offset), alongEast(offset + width)]
    const [offsetNoise, widthNoise] = [integer(-20, 20), integer(-20, 20)]
    const placement = {
      offset: Math.round(Math.min(near, far)) + offsetNoise,
      width: Math.round(Math.abs(far - near)) + widthNoise
    }
    const swing = pick(['in', 'out'])
    const otherSwing = swing === 'in' ? 'out' : 'in'
    const hinge = pick(['left', 'right'])
    // West's near Leaf at least 100 mm wide and its far one too, so East's stay so despite the noise on its width.
    const split = integer(100, width - 100)
    const eastSplit = Math.round(Math.abs(alongEast(offset + split) - Math.min(near, far)))
    const [opening, counterpart] = pick<[object, object]>([
      [
        { kind: 'door', height: 2000, leaf: { kind: 'hinged', hinge, swing } },
        {
          kind: 'door',
          height: 2000,
          leaf: { kind: 'hinged', hinge: hinge === 'left' ? 'right' : 'left', swing: otherSwing }
        }
      ],
      [
        { kind: 'door', height: 2000, leaf: { kind: 'double', swing, split } },
        { kind: 'door', height: 2000, leaf: { kind: 'double', swing: otherSwing, split: eastSplit } }
      ],
      [
        { kind: 'door', height: 2000, leaf: { kind: 'sliding' } },
        { kind: 'door', height: 2000, leaf: { kind: 'sliding' } }
      ],
      [
        { kind: 'window', sill: 800, height: 600, farHeight: 400, swing },
        { kind: 'window', sill: 800, height: 400, farHeight: 600, swing: otherSwing }
      ],
      [
        { kind: 'window', sill: 800, height: 600, farHeight: 400 },
        { kind: 'window', sill: 800, height: 400, farHeight: 600 }
      ],
      [
        { kind: 'passage', height: 2100 },
        { kind: 'passage', height: 2100 }
      ]
    ])
    const west = room(
      'West',
      [
        [0, 0],
        [3000, 0],
        [3000, wallLength],
        [0, wallLength]
      ],
      [{ ...opening, edge: 1, offset, width }]
    )
    const east = room('East', [start, [7000, 0], [7000, wallLength], end], [{ ...counterpart, edge: 3, ...placement }])
    return { home: homeOf(west, east), noise: Math.abs(offsetNoise) + Math.abs(widthNoise) }
  })
}

test('an Opening and its counterpart on Walls at an angle are reported alike, and accepted with little noise', () => {
  const openingPaths = [0, 1].map(i => ['storeys', 0, 'rooms', i, 'openings', 0].join())
  for (const { home, noise } of generateRoomPairs(2000, 1)) {
    const issues = issuesOf(home)
    assert.ok(
      issues.every(({ path }) => openingPaths.includes(path.join())),
      JSON.stringify({ home, issues })
    )
    const [west, east] = openingPaths.map(at =>
      issues.filter(({ path }) => path.join() === at).map(({ message }) => message)
    )
    assert.deepEqual(west, east, JSON.stringify({ home, issues }))
    // Rounding adds at most 1 mm to a corner, so noise of 3 mm leaves every corner within the Tolerance.
    if (noise <= 3) assert.deepEqual(issues, [], JSON.stringify(home))
  }
})
