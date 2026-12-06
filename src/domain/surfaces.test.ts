import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, clockwiseFootprint, coveredBalcony, kitchen, livingRoom } from '../../scripts/sample-data.ts'
import { type Room, type Surface, surfacesOf } from './index.ts'

type Direction = [number, number, number]

const withTerm = (surfaces: Surface[], term: Surface['term']): Surface[] =>
  surfaces.filter(surface => surface.term === term)

/** The unit direction a level or upright surface faces, by Newell's normal of its corners. */
const facing = ({ corners }: Surface): Direction => {
  const normal = corners.reduce<Direction>(
    ([sumX, sumY, sumZ], [x, y, z], i) => {
      const [nextX, nextY, nextZ] = corners[(i + 1) % corners.length] ?? [x, y, z]
      return [sumX + (y - nextY) * (z + nextZ), sumY + (z - nextZ) * (x + nextX), sumZ + (x - nextX) * (y + nextY)]
    },
    [0, 0, 0]
  )
  const [x, y, z] = normal
  // Adding 0 turns -0 into 0.
  const unit = (component: number): number => Math.round(component / Math.hypot(x, y, z)) + 0
  return [unit(x), unit(y), unit(z)]
}

test('a Room with a flat Ceiling shows its Floor, a rectangular Wall above every edge and its Ceiling', () => {
  assert.deepEqual(surfacesOf(kitchen), [
    {
      term: 'floor',
      corners: [
        [6000, 0, 0],
        [9200, 0, 0],
        [9200, 2800, 0],
        [6000, 2800, 0]
      ]
    },
    {
      term: 'wall',
      corners: [
        [9200, 0, 0],
        [6000, 0, 0],
        [6000, 0, 2450],
        [9200, 0, 2450]
      ]
    },
    {
      term: 'wall',
      corners: [
        [9200, 2800, 0],
        [9200, 0, 0],
        [9200, 0, 2450],
        [9200, 2800, 2450]
      ]
    },
    {
      term: 'wall',
      corners: [
        [6000, 2800, 0],
        [9200, 2800, 0],
        [9200, 2800, 2450],
        [6000, 2800, 2450]
      ]
    },
    {
      term: 'wall',
      corners: [
        [6000, 0, 0],
        [6000, 2800, 0],
        [6000, 2800, 2450],
        [6000, 0, 2450]
      ]
    },
    {
      term: 'ceiling',
      corners: [
        [6000, 2800, 2450],
        [9200, 2800, 2450],
        [9200, 0, 2450],
        [6000, 0, 2450]
      ]
    }
  ])
})

test('a balcony shows no Wall along its Open edges and its Ceiling over the covered strip only', () => {
  const surfaces = surfacesOf(coveredBalcony)

  assert.deepEqual(withTerm(surfaces, 'wall'), [
    {
      term: 'wall',
      corners: [
        [2500, 0, 0],
        [5500, 0, 0],
        [5500, 0, 2500],
        [2500, 0, 2500]
      ]
    }
  ])
  assert.deepEqual(withTerm(surfaces, 'ceiling'), [
    {
      term: 'ceiling',
      corners: [
        [2500, 0, 2500],
        [5500, 0, 2500],
        [5500, -600, 2500],
        [2500, -600, 2500]
      ]
    }
  ])
})

test('an L-shaped Room shows its whole Footprint as the Floor and a Wall facing inward above every edge', () => {
  const surfaces = surfacesOf(livingRoom)

  assert.deepEqual(withTerm(surfaces, 'floor'), [
    { term: 'floor', corners: livingRoom.footprint.map(([x, y]) => [x, y, 0]) }
  ])
  assert.deepEqual(withTerm(surfaces, 'wall').map(facing), [
    [0, 1, 0],
    [-1, 0, 0],
    [0, -1, 0],
    [-1, 0, 0],
    [0, -1, 0],
    [1, 0, 0]
  ])
})

test('a Room with a clockwise Footprint, saved under an older criterion, still faces its Floor up and its Walls inward', () => {
  const surfaces = surfacesOf({ ...kitchen, footprint: clockwiseFootprint })

  assert.deepEqual(surfaces.map(facing), [
    [0, 0, 1],
    [1, 0, 0],
    [0, -1, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, 0, -1]
  ])
})

test('a knee Wall reaches up to the sloped Ceiling face above it', () => {
  const [, , northWall] = withTerm(surfacesOf(atticStudy), 'wall')

  assert.deepEqual(northWall?.corners, [
    [0, 3600, 0],
    [4200, 3600, 0],
    [4200, 3600, 800],
    [0, 3600, 800]
  ])
})

test('a Wall up to 5 mm beyond the Ceiling faces reaches up to the plane of the nearest face, extended', () => {
  const [southSlope, collarBeamCeiling] = atticStudy.ceiling
  const northSlopeShortOfWall: Room['ceiling'][number] = [
    [0, 2000, 2400],
    [4200, 2000, 2400],
    [4200, 3596, 804],
    [0, 3596, 804]
  ]
  const room = { ...atticStudy, ceiling: [southSlope, collarBeamCeiling, northSlopeShortOfWall] }

  const [, , northWall] = withTerm(surfacesOf(room), 'wall')

  assert.deepEqual(northWall?.corners, [
    [0, 3600, 0],
    [4200, 3600, 0],
    [4200, 3600, 800],
    [0, 3600, 800]
  ])
})

test("a Room today's criteria reject, with Walls but no Ceiling faces and too few edges, shows its Floor only", () => {
  const room = { ...kitchen, edges: [kitchen.edges[0]], ceiling: [] }

  assert.deepEqual(surfacesOf(room), withTerm(surfacesOf(kitchen), 'floor'))
})
