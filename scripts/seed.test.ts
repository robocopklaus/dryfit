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

/** A Home whose only Storey, its ground floor, holds the Rooms. */
const homeWith = (name: string, rooms: unknown[]) => ({
  name,
  storeys: [{ name: 'Ground floor', elevation: 0, rooms }]
})

/** The names of the Rooms on each Storey of the saved Home with the given slug. */
const roomNamesOf = async (slug: string): Promise<string[][] | undefined> =>
  (await loadHome(slug))?.storeys.map(storey => storey.rooms.map(room => room.name))

/** Seeds the document over the test Home, asserts the run failed and left that Home alone, and returns its report. */
const failedReport = async ({ slug }: TestHome, document: unknown): Promise<string> => {
  const saved = await loadHome(slug)
  const { status, stdout, stderr } = seed(document)
  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.deepEqual(await loadHome(slug), saved)
  return stderr
}

test('the seed command saves the Home in a file and prints the path and name of each of its pages', async () => {
  const { name, slug } = testHome()

  const { status, stdout } = seed(homeWith(name, [kitchen]))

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
  assert.deepEqual(await roomNamesOf(slug), [['Kitchen']])
})

test('the seed command prints the Home cut away above each Storey but the highest, lowest first', async () => {
  const { name, slug } = testHome()

  const { status, stdout } = seed({
    name,
    storeys: [
      { name: 'Attic', elevation: 5600, rooms: [] },
      { name: 'Ground floor', elevation: 0, rooms: [kitchen] },
      { name: 'First floor', elevation: 2800, rooms: [] }
    ]
  })

  assert.equal(status, 0)
  assert.deepEqual(stdout.split('\n').slice(0, 3), [
    `/homes/${slug} ${name}`,
    `/homes/${slug}?upTo=ground-floor ${name} up to Ground floor`,
    `/homes/${slug}?upTo=first-floor ${name} up to First floor`
  ])
})

test('seeding a Home again replaces the one saved before', async () => {
  const { name, slug } = testHome()
  seed(homeWith(name, [kitchen]))

  const { status } = seed(homeWith(name, [livingRoom]))

  assert.equal(status, 0)
  assert.deepEqual(await roomNamesOf(slug), [['Living room']])
})

test('an invalid Home leaves the one saved before as it was and is reported with every issue and its path', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))

  const report = await failedReport(home, homeWith(home.name, [{ ...kitchen, footprint: clockwiseFootprint }, kitchen]))

  assert.equal(
    report,
    [
      '✖ footprintMustBeCounterclockwise',
      '  → at storeys[0].rooms[0].footprint',
      '✖ nameMustBeUnique',
      '  → at storeys[0].rooms[1].name',
      ''
    ].join('\n')
  )
})

test('a Home the database refuses leaves the one saved before as it was', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))

  // The database stores no NUL character in text, which no schema rules out.
  const report = await failedReport(home, homeWith(home.name, [livingRoom, { ...kitchen, name: 'Kitchen\u0000' }]))

  assert.match(report, /Failed query/)
})
