// First, as it sets which file the database layer opens.
import './test-database.ts'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { slugOf, type WholeHome } from '../src/domain/index.ts'
import { loadHome, loadModel } from '../src/lib/db.server.ts'
import { boxOfSize, dracoWebpGlbOfBoxes } from './glb-of-boxes.ts'
import { newDirectory } from './new-directory.ts'
import { kitchen } from './sample-data.ts'
import { sampleHome } from './sample-home.ts'
import { sampleHomeWith } from './sample-home-with.ts'

const directory = newDirectory()
// Beside the files the sample Home is written to, as its Sideboard's model resolves against their directory.
copyFileSync(join(import.meta.dirname, 'sample-sideboard.glb'), join(directory, 'sample-sideboard.glb'))

/** Runs the seed command on a file that holds the Home. */
const seed = (home: WholeHome) => {
  const file = join(directory, `${randomUUID()}.json`)
  writeFileSync(file, JSON.stringify(home))
  return spawnSync(process.execPath, ['scripts/seed.ts', file], { encoding: 'utf8' })
}

const key = randomUUID()
/** The sample Home under a name no other test uses, as no two Homes share a name. */
const home: WholeHome = { ...sampleHome, name: `Test home ${key}` }
const slug = `test-home-${key}`

/** The names of the Furnishings of each Room of the saved test Home, its Storeys' Rooms one after another. */
const furnishingNames = async (): Promise<string[][] | undefined> =>
  loadHome(slug)?.storeys.flatMap(storey => storey.rooms.map(room => room.furnishings.map(({ name }) => name)))

test('the seed command saves the Products and Furnishings, and a second seed replaces them with the file’s', async () => {
  assert.equal(seed(home).status, 0)
  assert.deepEqual(
    loadHome(slug)?.products.map(({ name }) => name),
    [
      'Armchair',
      'Bed',
      'Bench',
      'Chair',
      'Dining table',
      'Nightstand',
      'Shelf',
      'Side table',
      'Sideboard',
      'Tall cabinet',
      'Wardrobe'
    ]
  )
  assert.deepEqual(loadModel(slug, 'sideboard'), readFileSync(join(directory, 'sample-sideboard.glb')))
  assert.deepEqual(await furnishingNames(), [
    [],
    ['Bench'],
    ['Pantry', 'Small table', 'Tight pantry'],
    [],
    ['Stove shelf', 'Summer seating'],
    ['Side tables', 'Tight bedroom', 'Window seat'],
    ['Reading corner', 'Sideboards', 'Wardrobes']
  ])

  const { storeys } = sampleHomeWith([kitchen, { furnishings: [], chosenFurnishing: undefined }])
  const { status, stderr } = seed({ ...home, storeys })

  assert.equal(stderr, '')
  assert.equal(status, 0)
  assert.deepEqual(await furnishingNames(), [
    [],
    ['Bench'],
    [],
    [],
    ['Stove shelf', 'Summer seating'],
    ['Side tables', 'Tight bedroom', 'Window seat'],
    ['Reading corner', 'Sideboards', 'Wardrobes']
  ])
})

test('a Home whose model is missing is reported with its Product’s path, and nothing is saved', async () => {
  const name = `Test home ${randomUUID()}`
  const products = home.products?.map(product =>
    product.name === 'Sideboard' ? { ...product, model: 'missing.glb' } : product
  )

  const { status, stdout, stderr } = seed({ ...home, name, products })

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /^✖ Error: ENOENT: .+missing\.glb'\n {2}→ at products\[0\]\.model\n$/)
  assert.equal(loadHome(slugOf(name)), undefined)
})

test('the seed command saves a model compressed with Draco and textured with WebP as its bytes are', async () => {
  const name = `Test home ${randomUUID()}`
  const model = await dracoWebpGlbOfBoxes([boxOfSize(1200, 740, 420)])
  writeFileSync(join(directory, 'compressed-sideboard.glb'), model)
  const products = home.products?.map(product =>
    product.name === 'Sideboard' ? { ...product, model: 'compressed-sideboard.glb' } : product
  )

  const { status, stderr } = seed({ ...home, name, products })

  assert.equal(stderr, '')
  assert.equal(status, 0)
  assert.deepEqual(loadModel(slugOf(name), 'sideboard'), Buffer.from(model))
})
