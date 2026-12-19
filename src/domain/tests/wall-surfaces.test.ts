import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { kitchen, kitchenDiner, openEdge, wall } from '../../../scripts/sample-data.ts'
import { type Room, type Surface, surfacesOf } from '../index.ts'

type Face = Room['ceiling'][number]

const wallsOf = (room: Room): Surface[] => surfacesOf(room).filter(surface => surface.term === 'wall')

const [higherFace = [], lowerFace = []] = kitchenDiner.ceiling

/** The kitchen-diner with its lowered Ceiling face raised, in millimetres. */
const withLowerFaceRaisedBy = (raisedBy: number): Room => ({
  ...kitchenDiner,
  ceiling: [higherFace, lowerFace.map(([x, y, z]): Face[number] => [x, y, z + raisedBy])]
})

test('a knee Wall reaches up to the sloped Ceiling face above it', () => {
  const [, , northWall] = wallsOf(atticStudy)

  assert.deepEqual(northWall?.corners, [
    [0, 3600, 0],
    [4200, 3600, 0],
    [4200, 3600, 800],
    [0, 3600, 800]
  ])
})

test("a gable Wall's top edge follows the Ceiling and bends where it crosses both Ceiling face borders", () => {
  const [, eastWall, , westWall] = wallsOf(atticStudy)

  assert.deepEqual(eastWall?.corners, [
    [4200, 3600, 0],
    [4200, 0, 0],
    [4200, 0, 800],
    [4200, 1600, 2400],
    [4200, 2000, 2400],
    [4200, 3600, 800]
  ])
  assert.deepEqual(westWall?.corners, [
    [0, 0, 0],
    [0, 3600, 0],
    [0, 3600, 800],
    [0, 2000, 2400],
    [0, 1600, 2400],
    [0, 0, 800]
  ])
})

test('Walls up to 5 mm beyond the Ceiling faces and below a gap between them meet the Ceiling without a gap', () => {
  assert.deepEqual(
    wallsOf(atticBedroom).map(({ corners }) => corners),
    [
      [
        [7400, 0, 0],
        [4200, 0, 0],
        [4200, 0, 1000],
        [7400, 0, 1000]
      ],
      [
        [7400, 3600, 0],
        [7400, 0, 0],
        [7400, 0, 1000],
        [7400, 1802, 2802],
        [7400, 3600, 1000]
      ],
      [
        [4200, 3600, 0],
        [7400, 3600, 0],
        [7400, 3600, 1000],
        [4200, 3600, 1000]
      ],
      [
        [4200, 0, 0],
        [4200, 3600, 0],
        [4200, 3600, 1000],
        [4200, 1802, 2802],
        [4200, 0, 1000]
      ]
    ]
  )
})

test("where two Ceiling faces meet at different heights above a Wall, the Wall's top edge steps vertically", () => {
  const [southWall, , northWall] = wallsOf(kitchenDiner)

  assert.deepEqual(southWall?.corners, [
    [9200, 2800, 0],
    [6000, 2800, 0],
    [6000, 2800, 2200],
    [6600, 2800, 2200],
    [6600, 2800, 2500],
    [9200, 2800, 2500]
  ])
  assert.deepEqual(northWall?.corners, [
    [6000, 6000, 0],
    [9200, 6000, 0],
    [9200, 6000, 2500],
    [6600, 6000, 2500],
    [6600, 6000, 2200],
    [6000, 6000, 2200]
  ])
})

/** The heights along the top edge of the Room's first Wall. */
const southWallTop = (room: Room): number[] | undefined =>
  wallsOf(room)[0]
    ?.corners.slice(2)
    .map(([, , z]) => z)

test("where two Ceiling faces meet within the Tolerance of the same height above a Wall, the Wall's top edge only bends", () => {
  assert.deepEqual(southWallTop(withLowerFaceRaisedBy(296)), [2496, 2500, 2500])
  assert.deepEqual(southWallTop(withLowerFaceRaisedBy(294)), [2494, 2494, 2500, 2500])
})

test('a Footprint corner listed twice leaves an edge of no length with no Wall, so an Opening on it leaves no hole', () => {
  const [southWest, southEast, ...north] = kitchen.footprint
  const room: Room = {
    ...kitchen,
    footprint: [southWest, southEast, southEast, ...north],
    edges: [wall, ...kitchen.edges],
    openings: [{ kind: 'passage', edge: 1, offset: 0, width: 800, height: 2000 }]
  }

  // Without its Door, the kitchen's Walls have no holes.
  assert.deepEqual(wallsOf(room), wallsOf({ ...kitchen, openings: [] }))
})

test("a Wall under a Ceiling face that encloses no area seen from above, which today's criteria reject, reaches the mean height of the face's corners", () => {
  const ceiling: Face[] = [
    [
      [6000, 0, 2400],
      [7600, 1400, 2500],
      [9200, 2800, 2600]
    ]
  ]
  const room = { ...kitchen, edges: [wall, openEdge, openEdge, openEdge], ceiling, fixtures: [] }

  assert.deepEqual(
    wallsOf(room).map(({ corners }) => corners),
    [
      [
        [9200, 0, 0],
        [6000, 0, 0],
        [6000, 0, 2500],
        [9200, 0, 2500]
      ]
    ]
  )
})

test("Walls beyond a Ceiling face thinner than the Tolerance, which today's criteria reject, reach no more than the Tolerance above its highest corner", () => {
  // 4 mm thin seen from above, rising from 2400 to 2500 mm across it, so its plane is nearly upright.
  const ceiling: Face[] = [
    [
      [6000, 0, 2400],
      [9200, 0, 2400],
      [9200, 4, 2500],
      [6000, 4, 2500]
    ]
  ]
  const room = { ...kitchen, ceiling, fixtures: [] }

  assert.equal(Math.max(...wallsOf(room).flatMap(({ corners }) => corners.map(([, , height]) => height))), 2505)
})
