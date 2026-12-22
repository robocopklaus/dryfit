import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, lightOak } from '../../../scripts/sample-attic.ts'
import { clockwiseFootprint, coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import { generateRooms, hasValidShape } from '../../../scripts/generate-rooms.ts'
import { type Room, type Surface, surfacesOf } from '../index.ts'

type Direction = [number, number, number]
type Face = Room['ceiling'][number]

const withTerm = (surfaces: Surface[], term: Surface['term']): Surface[] =>
  surfaces.filter(surface => surface.term === term)

/** The kitchen without its Door and its Beam, so it shows only its Floor, Walls and Ceiling. */
const bareKitchen: Room = { ...kitchen, openings: [], fixtures: [] }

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
  assert.deepEqual(surfacesOf(bareKitchen), [
    {
      term: 'floor',
      corners: [
        [6000, 0, 0],
        [9200, 0, 0],
        [9200, 2800, 0],
        [6000, 2800, 0]
      ],
      holes: []
    },
    {
      term: 'wall',
      corners: [
        [9200, 0, 0],
        [6000, 0, 0],
        [6000, 0, 2450],
        [9200, 0, 2450]
      ],
      holes: []
    },
    {
      term: 'wall',
      corners: [
        [9200, 2800, 0],
        [9200, 0, 0],
        [9200, 0, 2450],
        [9200, 2800, 2450]
      ],
      holes: []
    },
    {
      term: 'wall',
      corners: [
        [6000, 2800, 0],
        [9200, 2800, 0],
        [9200, 2800, 2450],
        [6000, 2800, 2450]
      ],
      holes: []
    },
    {
      term: 'wall',
      corners: [
        [6000, 0, 0],
        [6000, 2800, 0],
        [6000, 2800, 2450],
        [6000, 0, 2450]
      ],
      holes: []
    },
    {
      term: 'ceiling',
      corners: [
        [6000, 2800, 2450],
        [9200, 2800, 2450],
        [9200, 0, 2450],
        [6000, 0, 2450]
      ],
      holes: []
    }
  ])
})

test('a balcony shows no Wall along its Open edges and its Ceiling over the covered strip only', () => {
  const surfaces = surfacesOf(coveredBalcony)

  assert.deepEqual(
    withTerm(surfaces, 'wall').map(({ corners }) => corners),
    [
      [
        [2500, 0, 0],
        [5500, 0, 0],
        [5500, 0, 2500],
        [2500, 0, 2500]
      ]
    ]
  )
  assert.deepEqual(
    withTerm(surfaces, 'ceiling').map(({ corners }) => corners),
    [
      [
        [2500, 0, 2500],
        [5500, 0, 2500],
        [5500, -600, 2500],
        [2500, -600, 2500]
      ]
    ]
  )
})

test('an L-shaped Room shows its whole Footprint as the Floor and a Wall facing inward above every edge', () => {
  const surfaces = surfacesOf(livingRoom)

  assert.deepEqual(withTerm(surfaces, 'floor'), [
    { term: 'floor', corners: livingRoom.footprint.map(([x, y]) => [x, y, 0]), holes: [] }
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
  const surfaces = surfacesOf({ ...bareKitchen, footprint: clockwiseFootprint })

  assert.deepEqual(surfaces.map(facing), [
    [0, 0, 1],
    [1, 0, 0],
    [0, -1, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, 0, -1]
  ])
})

test("a Room today's criteria reject, with Walls but no Ceiling faces and too few edges, shows its Floor only", () => {
  const room = { ...bareKitchen, edges: [kitchen.edges[0]], ceiling: [] }

  assert.deepEqual(surfacesOf(room), withTerm(surfacesOf(kitchen), 'floor'))
})

/** The vertical surfaces of the Ceiling: the steps between its faces. */
const stepsOf = (room: Room): Surface[] =>
  withTerm(surfacesOf(room), 'ceiling').filter(surface => facing(surface)[2] === 0)

const [higherFace = [], lowerFace = []] = kitchenDiner.ceiling

/** The kitchen-diner with its lowered Ceiling face narrowed away from the other face and raised, in millimetres. */
const withLowerFace = (narrowedBy: number, raisedBy: number): Room => ({
  ...kitchenDiner,
  ceiling: [higherFace, lowerFace.map(([x, y, z]): Face[number] => [x === 6600 ? x - narrowedBy : x, y, z + raisedBy])]
})

test('a Ceiling lowered over part of a Room steps vertically between its faces, facing into the Room', () => {
  assert.deepEqual(stepsOf(kitchenDiner), [
    {
      term: 'ceiling',
      corners: [
        [6600, 2800, 2200],
        [6600, 6000, 2200],
        [6600, 6000, 2500],
        [6600, 2800, 2500]
      ],
      holes: []
    }
  ])
  assert.deepEqual(stepsOf(kitchenDiner).map(facing), [[1, 0, 0]])
})

test('Ceiling faces meeting at the same height within the Tolerance do not step', () => {
  assert.deepEqual(stepsOf(atticStudy), [])
  assert.deepEqual(stepsOf(withLowerFace(0, 296)), [])
  assert.deepEqual(
    stepsOf(withLowerFace(0, 294)).map(({ corners }) => corners.map(([, , z]) => z)),
    [[2494, 2494, 2500, 2500]]
  )
})

test('Ceiling faces whose borders lie more than the Tolerance apart seen from above do not step', () => {
  assert.deepEqual(stepsOf(withLowerFace(4, 0)).map(facing), [[1, 0, 0]])
  assert.deepEqual(stepsOf(withLowerFace(6, 0)), [])
})

test('where Ceiling faces cross in height along their border, the step turns to face the other way', () => {
  // The lowered face rises from 2300 in the south to 2700 in the north, crossing the other face's 2500.
  const tilted = lowerFace.map(([x, y]): Face[number] => [x, y, 2300 + ((y - 2800) * 400) / 3200])
  const steps = stepsOf({ ...kitchenDiner, ceiling: [higherFace, tilted] })

  assert.deepEqual(steps.map(facing), [
    [-1, 0, 0],
    [1, 0, 0]
  ])
  assert.deepEqual(
    steps.map(({ corners }) => corners.map(corner => corner.map(Math.round))),
    [
      [
        [6600, 4440, 2505],
        [6600, 6000, 2700],
        [6600, 6000, 2500],
        [6600, 4440, 2500]
      ],
      [
        [6600, 2800, 2300],
        [6600, 4360, 2495],
        [6600, 4360, 2500],
        [6600, 2800, 2500]
      ]
    ]
  )
})

const clockwise = (face: Face): Face => face.toReversed()

test('a step faces into the Room whichever order and direction its faces are listed in', () => {
  const listings = [
    [lowerFace, higherFace],
    [clockwise(higherFace), lowerFace],
    [lowerFace, clockwise(higherFace)],
    [clockwise(lowerFace), clockwise(higherFace)]
  ]

  for (const ceiling of listings) assert.deepEqual(stepsOf({ ...kitchenDiner, ceiling }).map(facing), [[1, 0, 0]])
})

test("every Room with a valid shape shows surfaces with finite coordinates, each corner at a height the Room gives or within the Tolerance of its Ceiling corners' heights, whatever today's criteria say about it", () => {
  for (const room of generateRooms(5000, 1).filter(hasValidShape)) {
    const heights = room.ceiling.flat().map(([, , height]) => height)
    // The Tolerance of 5 mm.
    const [lowest, highest] = [Math.min(...heights) - 5, Math.max(...heights) + 5]
    // The Floor, the Railings, the Beams' lower edges, the Plinths' upper edges, and the bottoms and both tops of the
    // Openings in Walls.
    const givenHeights = [
      0,
      ...room.edges.flatMap(edge => (edge.kind === 'open' && edge.railing !== undefined ? [edge.railing] : [])),
      ...room.fixtures.flatMap(fixture =>
        fixture.kind === 'beam' ? [fixture.lowerEdge] : fixture.kind === 'plinth' ? [fixture.upperEdge] : []
      ),
      ...room.openings.flatMap(opening => {
        if ('face' in opening) return []
        if (opening.kind !== 'window') return [0, opening.height]
        const { sill, height, farHeight = height } = opening
        return [sill, sill + height, sill + farHeight]
      })
    ]
    const isBounded = (height: number): boolean =>
      givenHeights.includes(height) || (height >= lowest && height <= highest)
    for (const { corners, holes } of surfacesOf(room)) {
      const points = [corners, ...holes].flat()
      assert.ok(points.flat().every(Number.isFinite), JSON.stringify(room))
      assert.ok(
        points.every(([, , height]) => isBounded(height)),
        JSON.stringify(room)
      )
    }
  }
})

test("a Room's Floor alone shows its Finish's colour, and no surface has one in a Room without a Finish", () => {
  const [floor, ...others] = surfacesOf({ ...atticStudy, floorFinish: lightOak })
  assert.equal(floor?.term, 'floor')
  assert.equal(floor.colour, lightOak.colour)
  for (const surface of [...others, ...surfacesOf(atticStudy)]) assert.equal(surface.colour, undefined)
})
