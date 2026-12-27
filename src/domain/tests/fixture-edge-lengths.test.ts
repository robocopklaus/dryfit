import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kitchen, livingRoom } from '../../../scripts/sample-data.ts'
import { type Fixture, planLengthsOf, type Room } from '../index.ts'

/** The edges of the Room's Fixtures that show a length, one Fixture's after the other's. */
const fixtureEdgesOf = (room: Room) =>
  planLengthsOf(room)
    .filter(({ kind }) => kind === 'fixtureEdge')
    .map(({ segment }) => segment)

test('every edge of a Fixture standing free shows a length, running clockwise around it', () => {
  // Between the chimney's three edges and the Plinth's.
  assert.deepEqual(fixtureEdgesOf(livingRoom).slice(3, 7), [
    [
      [400, 4800],
      [1400, 4800]
    ],
    [
      [1400, 4800],
      [1400, 3600]
    ],
    [
      [1400, 3600],
      [400, 3600]
    ],
    [
      [400, 3600],
      [400, 4800]
    ]
  ])
})

/** A 200 × 200 mm column with its lower left corner at the point, listed counterclockwise. */
const columnAt = ([x, y]: Fixture['outline'][number]): Fixture => ({
  kind: 'column',
  outline: [
    [x, y],
    [x + 200, y],
    [x + 200, y + 200],
    [x, y + 200]
  ]
})

test("an edge whose midpoint lies 4 mm from its Room's Footprint shows no length", () => {
  const column = fixtureEdgesOf({ ...livingRoom, fixtures: [columnAt([3000, 4])] })

  // Its upper, right and left edges, but not its lower one along the Wall.
  assert.deepEqual(column, [
    [
      [3000, 204],
      [3200, 204]
    ],
    [
      [3200, 204],
      [3200, 4]
    ],
    [
      [3000, 4],
      [3000, 204]
    ]
  ])
})

test("an edge whose midpoint lies 6 mm from its Room's Footprint shows a length", () => {
  const column = fixtureEdgesOf({ ...livingRoom, fixtures: [columnAt([3000, 6])] })

  assert.deepEqual(column[2], [
    [3200, 6],
    [3000, 6]
  ])
  assert.equal(column.length, 4)
})

test('a column in a corner shows exactly its width and depth', () => {
  const column = fixtureEdgesOf({ ...livingRoom, fixtures: [columnAt([0, 0])] })

  // Its upper and right edges, not the two along the Walls.
  assert.deepEqual(column, [
    [
      [0, 200],
      [200, 200]
    ],
    [
      [200, 200],
      [200, 0]
    ]
  ])
})

test("an edge whose midpoint lies 4 mm from another Fixture's outline shows no length", () => {
  const [, stair] = livingRoom.fixtures

  // The column 4 mm below the Stair, whose lower edge's midpoint lies 100 mm beside the column.
  const edges = fixtureEdgesOf({ ...livingRoom, fixtures: [columnAt([600, 3396]), stair] })

  // Its right, lower and left edges, but not its upper one facing the Stair.
  assert.deepEqual(edges.slice(0, 3), [
    [
      [800, 3596],
      [800, 3396]
    ],
    [
      [800, 3396],
      [600, 3396]
    ],
    [
      [600, 3396],
      [600, 3596]
    ]
  ])
  // And the Stair's four.
  assert.equal(edges.length, 7)
})

test("an edge whose midpoint lies 6 mm from another Fixture's outline shows a length", () => {
  const [, stair] = livingRoom.fixtures

  const edges = fixtureEdgesOf({ ...livingRoom, fixtures: [columnAt([600, 3394]), stair] })

  assert.deepEqual(edges[0], [
    [600, 3594],
    [800, 3594]
  ])
  // Four of the column's and four of the Stair's.
  assert.equal(edges.length, 8)
})

test('a Beam shows no lengths, though its long edges stand free', () => {
  assert.deepEqual(fixtureEdgesOf(kitchen), [])
})

test('a chimney and a Plinth touching show no length where they touch', () => {
  const edges = fixtureEdgesOf(livingRoom)

  // The chimney's right, lower and left edges, not its upper one the Plinth stands against.
  assert.deepEqual(edges.slice(0, 3), [
    [
      [2500, 2400],
      [2500, 2000]
    ],
    [
      [2500, 2000],
      [2000, 2000]
    ],
    [
      [2000, 2000],
      [2000, 2400]
    ]
  ])
  // After the Stair's four, the Plinth's upper, right and left edges, not its lower one against the chimney.
  assert.deepEqual(edges.slice(7), [
    [
      [1900, 2900],
      [2600, 2900]
    ],
    [
      [2600, 2900],
      [2600, 2400]
    ],
    [
      [1900, 2400],
      [1900, 2900]
    ]
  ])
})

test('the edges of a Fixture listed clockwise still run clockwise around it', () => {
  const outline: Fixture['outline'] = [
    [600, 600],
    [600, 800],
    [800, 800],
    [800, 600]
  ]

  const column = fixtureEdgesOf({ ...livingRoom, fixtures: [{ kind: 'column', outline }] })

  assert.deepEqual(column, [
    [
      [600, 600],
      [600, 800]
    ],
    [
      [600, 800],
      [800, 800]
    ],
    [
      [800, 800],
      [800, 600]
    ],
    [
      [800, 600],
      [600, 600]
    ]
  ])
})
