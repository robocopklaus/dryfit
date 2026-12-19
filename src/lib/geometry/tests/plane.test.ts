import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cutHoles, type Point, type PolygonWithHoles, signedArea } from '../index.ts'

interface PolygonAreas {
  outline: number
  holes: number[]
}

const rectangle = (left: number, bottom: number, right: number, top: number): Point[] => [
  [left, bottom],
  [right, bottom],
  [right, top],
  [left, top]
]

/** The area of each polygon and its holes, largest first, as the points' order is the clipper's own. */
const areasOf = (polygons: PolygonWithHoles[]): PolygonAreas[] =>
  polygons
    .map(({ outline, holes }) => ({
      outline: Math.abs(signedArea(outline)),
      holes: holes.map(hole => Math.abs(signedArea(hole)))
    }))
    .toSorted((first, second) => second.outline - first.outline)

const wall = rectangle(0, 0, 3200, 2450)

test('a hole inside the polygon stays a hole', () => {
  assert.deepEqual(areasOf(cutHoles(wall, [rectangle(1000, 900, 1900, 2000)])), [
    { outline: 3200 * 2450, holes: [900 * 1100] }
  ])
})

test('a hole reaching beyond the polygon becomes a notch', () => {
  assert.deepEqual(areasOf(cutHoles(wall, [rectangle(-3, 0, 900, 2100)])), [
    { outline: 3200 * 2450 - 900 * 2100, holes: [] }
  ])
})

test('a hole reaching across the polygon cuts it apart', () => {
  assert.deepEqual(areasOf(cutHoles(wall, [rectangle(1000, 0, 1900, 2453)])), [
    { outline: 1300 * 2450, holes: [] },
    { outline: 1000 * 2450, holes: [] }
  ])
})

test('holes framing a ring leave the part inside it as a polygon of its own', () => {
  const ring = [
    rectangle(1000, 500, 2000, 600),
    rectangle(1000, 1400, 2000, 1500),
    rectangle(1000, 500, 1100, 1500),
    rectangle(1900, 500, 2000, 1500)
  ]

  assert.deepEqual(areasOf(cutHoles(wall, ring)), [
    { outline: 3200 * 2450, holes: [1000 * 1000] },
    { outline: 800 * 800, holes: [] }
  ])
})

test('a polygon or hole with a point that is not finite is left out', () => {
  const notFinite: Point[] = [
    [Number.NaN, 0],
    [1, 1],
    [0, 1]
  ]

  assert.deepEqual(areasOf(cutHoles(wall, [notFinite])), [{ outline: 3200 * 2450, holes: [] }])
  assert.deepEqual(cutHoles(notFinite, []), [])
})
