import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, livingRoom } from '../../../scripts/sample-data.ts'
import { type Room, type Surface, surfacesOf } from '../index.ts'

const surfacesOfTerm = (room: Room, term: Surface['term']): Surface[] =>
  surfacesOf(room).filter(surface => surface.term === term)

test("a Door is a hole in its Wall from the Floor up, at its offset along the Wall's edge", () => {
  const [, , , westWall] = surfacesOfTerm(atticStudy, 'wall')

  assert.deepEqual(westWall?.holes, [
    [
      [0, 2100, 0],
      [0, 1300, 0],
      [0, 1300, 2000],
      [0, 2100, 2000]
    ]
  ])
})

test("a Window is a hole in its Wall from its sill up, at its offset along the Wall's edge", () => {
  const [, eastWall] = surfacesOfTerm(atticStudy, 'wall')

  assert.deepEqual(eastWall?.holes, [
    [
      [4200, 1400, 900],
      [4200, 2200, 900],
      [4200, 2200, 2000],
      [4200, 1400, 2000]
    ]
  ])
})

test('a Window whose top slopes is a hole in its Wall whose top slopes from its near to its far side', () => {
  const [, eastWall] = surfacesOfTerm(atticBedroom, 'wall')

  assert.deepEqual(eastWall?.holes, [
    [
      [7400, 400, 800],
      [7400, 1400, 800],
      [7400, 1400, 2150],
      [7400, 400, 1150]
    ]
  ])
})

test("a roof Window is a hole in its Ceiling face: its rectangle seen from above, lifted onto the face's plane", () => {
  const [southSlope] = surfacesOfTerm(atticStudy, 'ceiling')

  assert.deepEqual(southSlope?.holes, [
    [
      [1500, 300, 1100],
      [2280, 300, 1100],
      [2280, 1300, 2100],
      [1500, 1300, 2100]
    ]
  ])
})

test('a Door and a Passage are holes in their Walls', () => {
  const [southWall, , , , northWall] = surfacesOfTerm(livingRoom, 'wall')

  assert.deepEqual(southWall?.holes, [
    [
      [3600, 0, 0],
      [4500, 0, 0],
      [4500, 0, 2100],
      [3600, 0, 2100]
    ]
  ])
  assert.deepEqual(northWall?.holes, [
    [
      [3000, 5000, 0],
      [1800, 5000, 0],
      [1800, 5000, 2100],
      [3000, 5000, 2100]
    ]
  ])
})

test("a Door seen from the balcony is a hole in its Wall where the living room's Door is", () => {
  const [wall] = surfacesOfTerm(coveredBalcony, 'wall')

  assert.deepEqual(wall?.holes, [
    [
      [4500, 0, 0],
      [3600, 0, 0],
      [3600, 0, 2100],
      [4500, 0, 2100]
    ]
  ])
})

test('an Opening that references a missing edge or Ceiling face, or sits along an Open edge, leaves no hole', () => {
  const rooms: Room[] = [
    {
      ...atticStudy,
      openings: [
        { kind: 'passage', edge: 4, offset: 500, width: 800, height: 2000 },
        {
          kind: 'window',
          face: 3,
          corners: [
            [1500, 300],
            [2280, 300],
            [2280, 1300],
            [1500, 1300]
          ]
        }
      ]
    },
    { ...coveredBalcony, openings: [{ kind: 'passage', edge: 0, offset: 1000, width: 900, height: 2100 }] }
  ]

  for (const room of rooms) assert.deepEqual(surfacesOf(room), surfacesOf({ ...room, openings: [] }))
})
