import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, livingRoom } from '../../../scripts/sample-data.ts'
import { stretchesOf, unbrokenPartsOf, type WallOpening } from '../index.ts'

/**
 * The Stretches of the "Living room"'s edge from [0, 0] to [6000, 0], 6000 mm long, with Passages in its Wall in place
 * of its Door, each by its offset and width.
 */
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

test("a Wall with one Opening midway has two Stretches, which with the Opening's width make up its edge", () => {
  // 3600 mm, the Passage's 900 mm and 1500 mm make up the edge's 6000 mm.
  assert.deepEqual(stretchesWith([3600, 900]), [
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

test('the parts of an edge no Opening breaks are its Stretches, or the whole edge, an Open one too', () => {
  // Only the edge from (5500, 0) to (2500, 0) holds a Door, 900 mm wide.
  assert.deepEqual(unbrokenPartsOf(coveredBalcony), [
    [
      [
        [2500, -1500],
        [5500, -1500]
      ]
    ],
    [
      [
        [5500, -1500],
        [5500, 0]
      ]
    ],
    [
      [
        [5500, 0],
        [4500, 0]
      ],
      [
        [3600, 0],
        [2500, 0]
      ]
    ],
    [
      [
        [2500, 0],
        [2500, -1500]
      ]
    ]
  ])
})
