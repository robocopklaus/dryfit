import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { atticStudy, lightOak, oak, sageGreenPaint, whitePaint } from '../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner } from '../../scripts/sample-data.ts'
import { readingCorner, sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import type { Product, Room, WholeHome } from '../domain/index.ts'
import { db, loadHome, loadHomes, loadModel, saveHome } from './db.server.ts'

after(() => db.$client.end())

interface TestName {
  name: string
  slug: string
}

/** A name no other test uses, as no two Homes share a name, with its slug. */
const testName = (): TestName => {
  const key = randomUUID()
  return { name: `Test home ${key}`, slug: `test-home-${key}` }
}

/** The value without the id the database gave each part of it, asserting each part with a slug has one. */
const withoutIds = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutIds)
  if (typeof value !== 'object' || value === null) return value
  if ('slug' in value) assert.ok('id' in value && typeof value.id === 'string')
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, part]) => (key === 'id' ? [] : [[key, withoutIds(part)]]))
  )
}

/** The saved Home with the slug, without its ids. */
const loadWithoutIds = async (slug: string): Promise<unknown> => withoutIds(await loadHome(slug))

/** A Home whose only Storey, its ground floor, holds the Rooms. */
const homeWith = (name: string, products: Product[], ...rooms: Room[]): WholeHome => ({
  name,
  products,
  storeys: [{ name: 'Ground floor', elevation: 0, rooms }]
})

const [sampleSideboard, armchair] = sampleProducts
assert.ok(sampleSideboard && armchair)
/** The sample Sideboard as it loads, without its model's path, which only the file the Home comes from gives meaning. */
const { model: _path, ...sideboard } = sampleSideboard

/** The bytes of a model, which the database keeps as they are, whatever they hold, and loads as a Buffer. */
const model = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0, 1, 2, 255])

test('a Home loads with its slug and Ground level, its Storeys ordered by elevation and the Rooms of each by Name', async () => {
  const { name, slug } = testName()
  const attic = { name: 'Attic', elevation: 2800 }
  const groundFloor = { name: 'Ground floor', elevation: 0 }
  const cellar = { name: 'Cellar', elevation: -2600 }

  await saveHome(
    {
      name,
      groundLevel: -300,
      storeys: [
        { ...attic, rooms: [atticStudy, kitchen] },
        { ...groundFloor, rooms: [kitchen, coveredBalcony, kitchenDiner] },
        { ...cellar, rooms: [] }
      ]
    },
    []
  )

  assert.deepEqual(await loadWithoutIds(slug), {
    slug,
    name,
    groundLevel: -300,
    products: [],
    storeys: [
      { slug: 'cellar', ...cellar, rooms: [] },
      {
        slug: 'ground-floor',
        ...groundFloor,
        rooms: [
          { slug: 'balcony', ...coveredBalcony, furnishings: [] },
          { slug: 'kitchen', ...kitchen, furnishings: [] },
          { slug: 'kitchen-diner', ...kitchenDiner, furnishings: [] }
        ]
      },
      {
        slug: 'attic',
        ...attic,
        rooms: [
          { slug: 'kitchen', ...kitchen, furnishings: [] },
          { slug: 'study', ...atticStudy, furnishings: [] }
        ]
      }
    ]
  })
})

test('a Room loads with the Finishes of its Floor, Walls, Ceiling and Fixtures and its Furnishings ordered by Name', async () => {
  const { name, slug } = testName()
  const study: Room = {
    ...atticStudy,
    floorFinish: lightOak,
    wallFinish: whitePaint,
    ceilingFinish: whitePaint,
    edges: atticStudy.edges.map((edge, i) => (i === 3 ? { kind: 'wall', finish: sageGreenPaint } : edge)),
    fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish: oak }))
  }

  await saveHome(homeWith(name, sampleProducts, { ...study, furnishings: [sideboards, readingCorner] }), [])

  assert.deepEqual(withoutIds((await loadHome(slug))?.storeys[0]?.rooms), [
    {
      slug: 'study',
      ...study,
      furnishings: [
        { slug: 'reading-corner', ...readingCorner },
        { slug: 'sideboards', ...sideboards }
      ]
    }
  ])
})

test('a Room loads with the Name given of its Chosen Furnishing, and one without a Chosen Furnishing without it', async () => {
  const { name, slug } = testName()
  const study = { ...atticStudy, chosenFurnishing: 'SIDEBOARDS' }

  await saveHome(
    homeWith(
      name,
      sampleProducts,
      { ...study, furnishings: [sideboards] },
      { ...kitchen, furnishings: [readingCorner] }
    ),
    []
  )

  assert.deepEqual(withoutIds((await loadHome(slug))?.storeys[0]?.rooms), [
    { slug: 'kitchen', ...kitchen, furnishings: [{ slug: 'reading-corner', ...readingCorner }] },
    { slug: 'study', ...study, furnishings: [{ slug: 'sideboards', ...sideboards }] }
  ])
})

test('a Home loads with its Products ordered by Name, each with what it has alone, and the model of one that has it', async () => {
  const { name, slug } = testName()
  const fitted = {
    ...armchair,
    name: 'Fitted wardrobe',
    clearance: { front: 600, back: 300, sides: 200, eitherSide: 700 },
    canStandInClearance: true,
    isCutToCeiling: true
  }

  await saveHome(homeWith(name, [sampleSideboard, fitted, armchair]), [model, undefined, undefined])

  assert.deepEqual(withoutIds((await loadHome(slug))?.products), [
    { slug: 'armchair', ...armchair, hasModel: false },
    { slug: 'fitted-wardrobe', ...fitted, hasModel: false },
    { slug: 'sideboard', ...sideboard, hasModel: true }
  ])
  assert.deepEqual(await loadModel(slug, 'sideboard'), model)
  assert.equal(await loadModel(slug, 'armchair'), undefined)
  assert.equal(await loadModel(slug, 'dresser'), undefined)
})

test('a Home saved again under its Name, or one that differs only in case and punctuation, leaves nothing of the one before', async () => {
  const { name, slug } = testName()
  const furnished = {
    ...homeWith(name, [sampleSideboard, armchair], { ...kitchen, floorFinish: lightOak, furnishings: [sideboards] }),
    groundLevel: -300
  }

  for (const newName of [name, `${name.toUpperCase()}!`]) {
    await saveHome(furnished, [model, undefined])

    await saveHome(homeWith(newName, [sampleSideboard], kitchen), [undefined])

    assert.deepEqual(await loadWithoutIds(slug), {
      slug,
      name: newName,
      products: [{ slug: 'sideboard', ...sideboard, hasModel: false }],
      storeys: [
        {
          slug: 'ground-floor',
          name: 'Ground floor',
          elevation: 0,
          rooms: [{ slug: 'kitchen', ...kitchen, furnishings: [] }]
        }
      ]
    })
    assert.equal(await loadModel(slug, 'sideboard'), undefined)
    assert.equal((await loadHomes()).filter(home => home.slug === slug).length, 1)
  }
})

test('every Home loads with its id, slug and name, ordered by name', async () => {
  const villa = testName()
  const flat = { name: `Attic flat ${villa.name}`, slug: `attic-flat-${villa.slug}` }
  await saveHome(homeWith(villa.name, []), [])
  await saveHome(homeWith(flat.name, []), [])

  // Other tests save Homes into the same database meanwhile.
  const homes = (await loadHomes()).filter(({ slug }) => slug.endsWith(villa.slug))

  assert.deepEqual(homes, [
    { id: (await loadHome(flat.slug))?.id, ...flat },
    { id: (await loadHome(villa.slug))?.id, ...villa }
  ])
})
