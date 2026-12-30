import { databaseFile } from '../../scripts/own-database.ts'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { kitchen, kitchenDiner } from '../../scripts/sample-data.ts'
import { sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import { sampleHome } from '../../scripts/sample-home.ts'
import { type Product, type Room, savedHomeOf, type WholeHome } from '../domain/index.ts'
import { loadHome, loadHomes, loadModel, saveHome } from './db.server.ts'

interface TestName {
  name: string
  slug: string
}

/** A name no other test uses, as no two Homes share a name, with its slug. */
const testName = (): TestName => {
  const key = randomUUID()
  return { name: `Test home ${key}`, slug: `test-home-${key}` }
}

/** A Home whose only Storey, its ground floor, holds the Rooms. */
const homeWith = (name: string, products: Product[], ...rooms: Room[]): WholeHome => ({
  name,
  products,
  storeys: [{ name: 'Ground floor', elevation: 0, rooms }]
})

const [sideboard, armchair] = sampleProducts
assert.ok(sideboard && armchair)

/** The bytes of a model, which the database keeps as they are, whatever they hold. */
const model = Uint8Array.of(0x67, 0x6c, 0x54, 0x46, 0, 1, 2, 255)

test('a Home and the models of its Products load as saved', () => {
  const { name, slug } = testName()
  const home = { ...sampleHome, name }

  saveHome(
    home,
    sampleProducts.map(product => (product === sideboard ? model : undefined))
  )

  assert.deepEqual(loadHome(slug), savedHomeOf(home))
  assert.deepEqual(loadModel(slug, 'sideboard'), model)
  assert.equal(loadModel(slug, 'armchair'), undefined)
  assert.equal(loadModel(slug, 'dresser'), undefined)
})

test('a Home saved again under its Name, or one that differs only in case and punctuation, leaves nothing of the one before', () => {
  const { name, slug } = testName()
  const furnished = {
    ...homeWith(name, [sideboard, armchair], { ...kitchen, furnishings: [sideboards] }),
    groundLevel: -300
  }

  for (const newName of [name, `${name.toUpperCase()}!`]) {
    const home = homeWith(newName, [armchair], kitchenDiner)
    saveHome(furnished, [model, undefined])

    saveHome(home, [undefined])

    assert.deepEqual(loadHome(slug), savedHomeOf(home))
    assert.equal(loadModel(slug, 'sideboard'), undefined)
    assert.deepEqual(
      loadHomes().filter(saved => saved.slug === slug),
      [{ slug, name: newName }]
    )
  }
})

test('a save that fails once the Home saved before is deleted leaves that one and its models as they were', () => {
  const { name, slug } = testName()
  const home = homeWith(name, [sideboard], kitchen)
  saveHome(home, [model])

  // Two models under one Name, which no validated Home has.
  assert.throws(
    () => saveHome(homeWith(name, [armchair, armchair], kitchenDiner), [model, model]),
    /UNIQUE constraint failed/
  )

  assert.deepEqual(loadHome(slug), savedHomeOf(home))
  assert.deepEqual(loadModel(slug, 'sideboard'), model)
})

test('a Home loads as it was while another connection is in the middle of saving a large model', () => {
  const { name, slug } = testName()
  const home = homeWith(name, [sideboard], kitchen)
  saveHome(home, [model])
  const other = new DatabaseSync(databaseFile)
  try {
    other.exec('begin immediate')
    // 20 MB, more than SQLite keeps in memory, so it writes to its files before the save ends.
    other.prepare('update model set bytes = ? where home_slug = ?').run(new Uint8Array(20_000_000), slug)

    assert.deepEqual(loadHome(slug), savedHomeOf(home))
    assert.deepEqual(loadModel(slug, 'sideboard'), model)
  } finally {
    other.close()
  }
})

test('every Home loads with its slug and Name, ordered by Name', () => {
  const villa = testName()
  const flat = { name: `Attic flat ${villa.name}`, slug: `attic-flat-${villa.slug}` }
  saveHome(homeWith(villa.name, []), [])
  saveHome(homeWith(flat.name, []), [])

  // The other tests' Homes lie in the same database.
  const homes = loadHomes().filter(({ slug }) => slug.endsWith(villa.slug))

  assert.deepEqual(homes, [flat, villa])
})
