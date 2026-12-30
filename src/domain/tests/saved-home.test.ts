import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { kitchen } from '../../../scripts/sample-data.ts'
import { readingCorner, sampleProducts, sideboards } from '../../../scripts/sample-furnishings.ts'
import { savedHomeOf } from '../index.ts'

const [sampleSideboard, armchair] = sampleProducts
assert.ok(sampleSideboard?.model && armchair)
const { model: _path, ...sideboard } = sampleSideboard

test('a saved Home has a slug for each part, its Storeys by elevation and all else by Name, and tells of a model without its path', () => {
  // By code unit "Ö" comes after "Z", in a locale such as German before it.
  const [opening, room] = [
    { ...readingCorner, name: 'Öffnung' },
    { ...sideboards, name: 'Zimmer' }
  ]

  const saved = savedHomeOf({
    name: 'Sea villa',
    groundLevel: -300,
    products: [{ ...armchair, name: 'Öffnung' }, sampleSideboard, { ...armchair, name: 'Zimmer' }],
    storeys: [
      {
        name: 'Attic',
        elevation: 2800,
        rooms: [
          { ...kitchen, name: 'Öffnung' },
          { ...atticStudy, furnishings: [opening, room, sideboards] },
          { ...kitchen, name: 'Zimmer' }
        ]
      },
      { name: 'Ground floor', elevation: 0, rooms: [] },
      { name: 'Cellar', elevation: -2600, rooms: [] }
    ]
  })

  assert.deepEqual(saved, {
    slug: 'sea-villa',
    name: 'Sea villa',
    groundLevel: -300,
    products: [
      { ...sideboard, slug: 'sideboard', hasModel: true },
      { ...armchair, name: 'Zimmer', slug: 'zimmer', hasModel: false },
      { ...armchair, name: 'Öffnung', slug: 'öffnung', hasModel: false }
    ],
    storeys: [
      { slug: 'cellar', name: 'Cellar', elevation: -2600, rooms: [] },
      { slug: 'ground-floor', name: 'Ground floor', elevation: 0, rooms: [] },
      {
        slug: 'attic',
        name: 'Attic',
        elevation: 2800,
        rooms: [
          {
            ...atticStudy,
            slug: 'study',
            furnishings: [
              { ...sideboards, slug: 'sideboards' },
              { ...room, slug: 'zimmer' },
              { ...opening, slug: 'öffnung' }
            ]
          },
          { ...kitchen, name: 'Zimmer', slug: 'zimmer', furnishings: [] },
          { ...kitchen, name: 'Öffnung', slug: 'öffnung', furnishings: [] }
        ]
      }
    ]
  })
})

test('a saved Home whose file leaves out its Products and Furnishings has empty lists of them', () => {
  assert.deepEqual(savedHomeOf({ name: 'Flat', storeys: [{ name: 'Ground floor', elevation: 0, rooms: [kitchen] }] }), {
    slug: 'flat',
    name: 'Flat',
    products: [],
    storeys: [
      {
        slug: 'ground-floor',
        name: 'Ground floor',
        elevation: 0,
        rooms: [{ ...kitchen, slug: 'kitchen', furnishings: [] }]
      }
    ]
  })
})

test('Storeys at one elevation keep the order of the file', () => {
  const storeys = ['Garden house', 'Annex'].map(name => ({ name, elevation: 0, rooms: [] }))
  assert.deepEqual(
    savedHomeOf({ name: 'Farm', storeys }).storeys.map(({ name }) => name),
    ['Garden house', 'Annex']
  )
})
