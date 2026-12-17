import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { WholeHome } from '../src/domain/index.ts'
import { db, loadHome } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-home.ts'

after(() => db.$client.end())

const directory = mkdtempSync(join(tmpdir(), 'dryfit-seed-'))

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
    ['Armchair', 'Bench', 'Shelf', 'Side table', 'Sideboard', 'Tall cabinet']
  )
  assert.deepEqual(await furnishingNames(), [
    [],
    ['Bench'],
    ['Pantry'],
    [],
    ['Stove shelf'],
    [],
    ['Reading corner', 'Sideboards']
  ])

  const withoutPantry = home.storeys.map(storey => ({
    ...storey,
    rooms: storey.rooms.map(room => ({
      ...room,
      furnishings: room.furnishings?.filter(({ name }) => name !== 'Pantry')
    }))
  }))
  const { status, stderr } = seed({ ...home, storeys: withoutPantry })

  assert.equal(stderr, '')
  assert.equal(status, 0)
  assert.deepEqual(await furnishingNames(), [
    [],
    ['Bench'],
    [],
    [],
    ['Stove shelf'],
    [],
    ['Reading corner', 'Sideboards']
  ])
})

test('the seed command prints each Room’s page with each of its Furnishings after the Room’s own', async () => {
  const { status, stdout } = seed({ ...home, name: `Test home ${randomUUID()}` })

  assert.equal(status, 0)
  assert.deepEqual(
    stdout
      .split('\n')
      .filter(line => line.includes('/rooms/study'))
      .map(line => line.replace(/^\S+\/rooms\//, '')),
    [
      'study Study',
      'study?furnishing=sideboards Study with Sideboards',
      'study?furnishing=reading-corner Study with Reading corner'
    ]
  )
})
