import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { db, loadHome } from '../src/lib/db.server.ts'
import { clockwiseFootprint, kitchen, livingRoom } from './sample-data.ts'

after(() => db.$client.end())

const directory = mkdtempSync(join(tmpdir(), 'dryfit-seed-'))

/** Runs the seed command on a file that holds the document. */
const seed = (document: unknown) => {
  const file = join(directory, `${randomUUID()}.json`)
  writeFileSync(file, JSON.stringify(document))
  return spawnSync(process.execPath, ['scripts/seed.ts', file], { encoding: 'utf8' })
}

interface TestHome {
  name: string
  slug: string
}

/** A name no other test uses, as no two Homes share a name, with its slug. */
const testHome = (): TestHome => {
  const key = randomUUID()
  return { name: `Test home ${key}`, slug: `test-home-${key}` }
}

test('the seed command saves the Home in a file and prints the path and name of each of its pages', async () => {
  const { name, slug } = testHome()

  const { status, stdout } = seed({ name, storeys: [{ name: 'Ground floor', elevation: 0, rooms: [kitchen] }] })

  assert.equal(status, 0)
  assert.equal(
    stdout,
    [
      `/homes/${slug} ${name}`,
      `/homes/${slug}/storeys/ground-floor Ground floor`,
      `/homes/${slug}/storeys/ground-floor?view=plan Ground floor plan`,
      `/homes/${slug}/storeys/ground-floor/rooms/kitchen Kitchen`,
      ''
    ].join('\n')
  )
  assert.deepEqual(
    (await loadHome(slug))?.storeys.map(storey => storey.rooms.map(room => room.name)),
    [['Kitchen']]
  )
})

test('seeding a Home again replaces the one saved before', async () => {
  const { name, slug } = testHome()
  seed({ name, storeys: [{ name: 'Ground floor', elevation: 0, rooms: [kitchen] }] })

  const { status } = seed({ name, storeys: [{ name: 'Ground floor', elevation: 0, rooms: [livingRoom] }] })

  assert.equal(status, 0)
  assert.deepEqual(
    (await loadHome(slug))?.storeys.map(storey => storey.rooms.map(room => room.name)),
    [['Living room']]
  )
})

test('an invalid Home leaves the one saved before as it was and is reported with every issue and its path', async () => {
  const { name, slug } = testHome()
  seed({ name, storeys: [{ name: 'Ground floor', elevation: 0, rooms: [kitchen] }] })
  const saved = await loadHome(slug)

  const { status, stdout, stderr } = seed({
    name,
    storeys: [
      { name: 'Ground floor', elevation: 0, rooms: [{ ...livingRoom, footprint: clockwiseFootprint }, livingRoom] }
    ]
  })

  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.match(stderr, /footprintMustBeCounterclockwise\n {2}→ at storeys\[0\]\.rooms\[0\]\.footprint/)
  assert.match(stderr, /nameMustBeUnique\n {2}→ at storeys\[0\]\.rooms\[1\]\.name/)
  assert.deepEqual(await loadHome(slug), saved)
})
