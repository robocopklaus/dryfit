import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, livingRoom } from '../../scripts/sample-data.ts'
import { stretchesOf, type WallOpening } from './index.ts'

test("a Wall with one Opening midway has two Stretches, which with the Opening's width make up its edge", () => {
  // The edge from [0, 0] to [6000, 0] is 6000 mm long, and its Door 900 mm wide 3600 mm from its start.
  const [stretches] = stretchesOf(livingRoom)

  assert.deepEqual(stretches, [
    [
      [0, 0],
      [3600, 0]
    ],
    [
      [4500, 0],
      [6000, 0]
    ]
  ])
})

/** The Stretches of the "Living room"'s edge from [0, 0] to [6000, 0] with Passages there, each by its offset and width. */
const stretchesWith = (...passages: [number, number][]) =>
  stretchesOf({
    ...livingRoom,
    openings: passages.map(([offset, width]): WallOpening => ({
      kind: 'passage',
      edge: 0,
      offset,
      width,
      height: 2000
    }))
  })[0]

test('an Opening 4 mm from a corner leaves no Stretch there', () => {
  assert.deepEqual(stretchesWith([4, 900]), [
    [
      [904, 0],
      [6000, 0]
    ]
  ])
})

test('an Opening 6 mm from a corner leaves a Stretch there', () => {
  assert.deepEqual(stretchesWith([6, 900]), [
    [
      [0, 0],
      [6, 0]
    ],
    [
      [906, 0],
      [6000, 0]
    ]
  ])
})

test('two Openings 4 mm apart leave no Stretch between them', () => {
  assert.deepEqual(stretchesWith([1000, 900], [1904, 900]), [
    [
      [0, 0],
      [1000, 0]
    ],
    [
      [2804, 0],
      [6000, 0]
    ]
  ])
})

test('two Openings 6 mm apart leave a Stretch between them', () => {
  assert.deepEqual(stretchesWith([1000, 900], [1906, 900]), [
    [
      [0, 0],
      [1000, 0]
    ],
    [
      [1900, 0],
      [1906, 0]
    ],
    [
      [2806, 0],
      [6000, 0]
    ]
  ])
})

test('two overlapping Openings leave no Stretch between them', () => {
  assert.deepEqual(stretchesWith([1000, 900], [1500, 900]), [
    [
      [0, 0],
      [1000, 0]
    ],
    [
      [2400, 0],
      [6000, 0]
    ]
  ])
})

test('an Opening reaching 3 mm past a corner, within the Tolerance, leaves no Stretch there', () => {
  assert.deepEqual(stretchesWith([-3, 900]), [
    [
      [897, 0],
      [6000, 0]
    ]
  ])
})

test('a Wall without an Opening and an Open edge have no Stretches', () => {
  // The "Living room"'s edge from [6000, 0] to [6000, 3000], and the "Balcony"'s Open edge from [2500, -1500] to
  // [5500, -1500].
  assert.deepEqual(stretchesOf(livingRoom)[1], [])
  assert.deepEqual(stretchesOf(coveredBalcony)[0], [])
})
