import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { slugOf, type WholeHome } from '../src/domain/index.ts'
import { db, loadHome, loadModel } from '../src/lib/db.server.ts'
import { boxOfSize, dracoWebpGlbOfBoxes } from './glb-of-boxes.ts'
import { newDirectory } from './new-directory.ts'
import { sampleHome } from './sample-home.ts'

after(() => db.$client.end())

const directory = newDirectory()
// Beside the files the sample Home is written to, as its Sideboard's model resolves against their directory.
copyFileSync(join(import.meta.dirname, 'sample-sideboard.glb'), join(directory, 'sample-sideboard.glb'))

/** Runs the seed command on a file that holds the Home, without --replace. */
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
  (await loadHome(slug))?.storeys.flatMap(storey => storey.rooms.map(room => room.furnishings.map(({ name }) => name)))

test('the seed command saves the Products and Furnishings, and a second seed replaces them with the file’s', async () => {
  assert.equal(seed(home).status, 0)
  assert.deepEqual(
    (await loadHome(slug))?.products.map(({ name }) => name),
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
  assert.deepEqual(await loadModel(slug, 'sideboard'), readFileSync(join(directory, 'sample-sideboard.glb')))
  assert.deepEqual(await furnishingNames(), [
    [],
    ['Bench'],
    ['Pantry', 'Small table', 'Tight pantry'],
    [],
    ['Stove shelf', 'Summer seating'],
    ['Side tables', 'Tight bedroom', 'Window seat'],
    ['Reading corner', 'Sideboards', 'Wardrobes']
  ])

  const withEmptyKitchen = home.storeys.map(storey => ({
    ...storey,
    rooms: storey.rooms.map(room => ({
      ...room,
      furnishings: room.name === 'Kitchen' ? [] : room.furnishings
    }))
  }))
  const { status, stderr } = seed({ ...home, storeys: withEmptyKitchen })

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

test('the seed command prints each Room’s page and Plan, empty and then with each of its Furnishings, on its Plan also with the last Piece picked', async () => {
  const { status, stdout } = seed({ ...home, name: `Test home ${randomUUID()}` })

  assert.equal(status, 0)
  assert.deepEqual(
    stdout
      .split('\n')
      .filter(line => line.includes('/rooms/study'))
      .map(line => line.replace(/^\S+\/rooms\//, '')),
    [
      'study Study',
      'study?view=plan Study plan',
      'study?furnishing=sideboards Study with Sideboards',
      'study?view=plan&furnishing=sideboards Study plan with Sideboards',
      'study?view=plan&furnishing=sideboards&piece=1 Study plan with Sideboards piece 1',
      'study?furnishing=reading-corner Study with Reading corner',
      'study?view=plan&furnishing=reading-corner Study plan with Reading corner',
      'study?view=plan&furnishing=reading-corner&piece=3 Study plan with Reading corner piece 3',
      'study?furnishing=wardrobes Study with Wardrobes',
      'study?view=plan&furnishing=wardrobes Study plan with Wardrobes',
      'study?view=plan&furnishing=wardrobes&piece=2 Study plan with Wardrobes piece 2'
    ]
  )
})

test('the seed command prints each Storey’s page and Plan furnished after its Plan, for a Storey with a furnished Room only', async () => {
  const { status, stdout } = seed({ ...home, name: `Test home ${randomUUID()}` })

  assert.equal(status, 0)
  assert.deepEqual(
    stdout
      .split('\n')
      .filter(line => line.includes('/storeys/') && !line.includes('/rooms/'))
      .map(line => line.replace(/^\S+\/storeys\//, '')),
    [
      'cellar Cellar',
      'cellar?view=plan Cellar plan',
      'ground-floor Ground floor',
      'ground-floor?view=plan Ground floor plan',
      'ground-floor?furnished=true Ground floor furnished',
      'ground-floor?view=plan&furnished=true Ground floor plan furnished',
      'attic Attic',
      'attic?view=plan Attic plan',
      'attic?furnished=true Attic furnished',
      'attic?view=plan&furnished=true Attic plan furnished'
    ]
  )
})

test('the seed command prints the Home’s page furnished after it is cut away, for a Home with a furnished Room only', async () => {
  const name = `Test home ${randomUUID()}`
  const { status, stdout } = seed({ ...home, name })

  assert.equal(status, 0)
  assert.deepEqual(
    stdout
      .split('\n')
      .filter(line => line !== '' && !line.includes('/storeys/'))
      .map(line => line.replace(`/homes/${slugOf(name)}`, '').replace(name, 'Home')),
    [
      ' Home',
      '?upTo=cellar Home up to Cellar',
      '?upTo=ground-floor Home up to Ground floor',
      '?furnished=true Home furnished'
    ]
  )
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
  assert.equal(await loadHome(slugOf(name)), undefined)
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
  assert.deepEqual(await loadModel(slugOf(name), 'sideboard'), Buffer.from(model))
})
