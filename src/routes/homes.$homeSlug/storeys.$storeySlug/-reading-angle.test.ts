import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readingOf } from './-reading-angle.ts'

test('a label reads left to right, whichever way its segment runs', () => {
  assert.deepEqual(
    readingOf([
      [0, 0],
      [800, 0]
    ]),
    { angle: 0, isReversed: false }
  )
  assert.deepEqual(
    readingOf([
      [800, 0],
      [0, 0]
    ]),
    { angle: 0, isReversed: true }
  )
  // Up to the right on the Plan, so counterclockwise on screen.
  assert.deepEqual(
    readingOf([
      [0, 0],
      [800, 800]
    ]),
    { angle: -45, isReversed: false }
  )
  assert.deepEqual(
    readingOf([
      [800, 800],
      [0, 0]
    ]),
    { angle: -45, isReversed: true }
  )
})

test('a label along an upright segment reads bottom to top, though a rounding error tilts it to either side', () => {
  for (const tilt of [-1e-12, 0, 1e-12]) {
    assert.deepEqual(
      readingOf([
        [0, 0],
        [tilt, 800]
      ]),
      { angle: -90, isReversed: false },
      `up, tilted by ${tilt}`
    )
    assert.deepEqual(
      readingOf([
        [tilt, 800],
        [0, 0]
      ]),
      { angle: -90, isReversed: true },
      `down, tilted by ${tilt}`
    )
  }
})
