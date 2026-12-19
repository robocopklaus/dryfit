import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import { groundOf, type Home, type Room, type SavedRoom, type Storey } from '../index.ts'

const saved = (room: Room): SavedRoom => ({ ...room, id: room.name, slug: room.name, furnishings: [] })

const storeyOf = (name: string, elevation: number, rooms: Room[]): Storey => ({
  id: name,
  slug: name,
  name,
  elevation,
  rooms: rooms.map(saved)
})

/** A Home with a ground floor at 0 and an attic at 2800, whose Rooms reach from (0, -1500) to (9200, 6000). */
const villa = (groundLevel: number | undefined, ...storeys: Storey[]): Home => ({
  id: 'villa',
  slug: 'villa',
  name: 'Villa',
  groundLevel,
  products: [],
  storeys: [
    ...storeys,
    storeyOf('Ground floor', 0, [kitchen, coveredBalcony, livingRoom, kitchenDiner]),
    storeyOf('Attic', 2800, [atticStudy, atticBedroom])
  ]
})

test('a Home without a Ground level shows no ground', () => {
  assert.deepEqual(groundOf(villa(undefined)), [])
})

test('the ground lies level at the Ground level and reaches 3 m beyond every Room of the Home', () => {
  assert.deepEqual(groundOf(villa(-300)), [
    {
      term: 'groundLevel',
      corners: [
        [-3000, -4500, -300],
        [12200, -4500, -300],
        [12200, 9000, -300],
        [-3000, 9000, -300]
      ],
      holes: []
    }
  ])
})

test('the Rooms of every Storey below the Ground level cut their Footprints out of the ground, each the other way round', () => {
  const cellar = storeyOf('Cellar', -2400, [kitchen, kitchenDiner])

  assert.deepEqual(groundOf(villa(-300, cellar))[0]?.holes, [
    [
      [6000, 2800, -300],
      [9200, 2800, -300],
      [9200, 0, -300],
      [6000, 0, -300]
    ],
    [
      [6000, 6000, -300],
      [9200, 6000, -300],
      [9200, 2800, -300],
      [6000, 2800, -300]
    ]
  ])
})

test('a Storey at the Ground level stands on the ground and cuts no hole', () => {
  assert.deepEqual(groundOf(villa(0))[0]?.holes, [])
})

test('a Home without Rooms shows no ground', () => {
  assert.deepEqual(groundOf({ id: 'flat', slug: 'flat', name: 'Flat', groundLevel: 0, products: [], storeys: [] }), [])
})
