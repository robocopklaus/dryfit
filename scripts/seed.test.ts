import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { db, loadHome } from '../src/lib/db.server.ts'
import { newDirectory } from './new-directory.ts'
import { clockwiseFootprint, kitchen, kitchenDiner } from './sample-data.ts'

after(() => db.$client.end())

const directory = newDirectory()

/** Runs the seed command, with the options given, on a file that holds the document. */
const seed = (document: unknown, ...options: string[]) => {
  const file = join(directory, `${randomUUID()}.json`)
  writeFileSync(file, JSON.stringify(document))
  return spawnSync(process.execPath, ['scripts/seed.ts', file, ...options], { encoding: 'utf8' })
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

/** Seeds the document, with the options given, over the test Home, asserts the run failed and left that Home alone, and returns its report. */
const failedReport = async ({ slug }: TestHome, document: unknown, ...options: string[]): Promise<string> => {
  const saved = await loadHome(slug)
  const { status, stdout, stderr } = seed(document, ...options)
  assert.equal(status, 1)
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
      `/homes/${slug}/storeys/ground-floor/rooms/kitchen?view=plan Kitchen plan`,
      ''
    ].join('\n')
  )
  assert.deepEqual(await roomNamesOf(slug), [['Kitchen']])
})

test('the seed command prints the Home cut away above each Storey but the highest, lowest first, and not furnished without a Furnishing', async () => {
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
  // Without a Furnishing, the Home has no page furnished.
  assert.deepEqual(
    stdout.split('\n').filter(line => line !== '' && !line.includes('/storeys/')),
    [
      `/homes/${slug} ${name}`,
      `/homes/${slug}?upTo=ground-floor ${name} up to Ground floor`,
      `/homes/${slug}?upTo=first-floor ${name} up to First floor`
    ]
  )
})

test('a changed file seeded again replaces the saved Home with the file’s', async () => {
  const { name, slug } = testHome()
  assert.equal(seed({ ...homeWith(name, [kitchen, kitchenDiner]), groundLevel: -1100 }).status, 0)
  // The Kitchen 10 mm lower, no Kitchen-diner, the Storey raised and other ground.
  const lowerKitchen = { ...kitchen, ceiling: kitchen.ceiling.map(face => face.map(([x, y]) => [x, y, 2440])) }
  const storeys = [{ name: 'Ground floor', elevation: 40, rooms: [lowerKitchen] }]

  const { status, stderr } = seed({ name, groundLevel: -800, storeys })

  assert.equal(stderr, '')
  assert.equal(status, 0)
  const saved = await loadHome(slug)
  assert.equal(saved?.groundLevel, -800)
  assert.deepEqual(
    saved.storeys.map(({ id: _id, slug: _slug, rooms, ...storey }) => ({
      ...storey,
      rooms: rooms.map(({ id: _roomId, slug: _roomSlug, furnishings: _furnishings, ...room }) => room)
    })),
    storeys
  )
})

test('an unknown option, such as --replace, is reported by its name and saves nothing', async () => {
  const home = testHome()

  assert.match(await failedReport(home, homeWith(home.name, [kitchen]), '--replace'), /Unknown option '--replace'/)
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
  const document = homeWith(home.name, [kitchenDiner, { ...kitchen, name: 'Kitchen\u0000' }])
  const report = await failedReport(home, document)

  assert.match(report, /Failed query/)
})

test('the seed command without DATABASE_URL names the variable and where to set it', () => {
  // oxlint-disable-next-line node/no-process-env -- the child needs the whole environment but the variable
  const env = { ...process.env, DATABASE_URL: undefined }

  const { status, stderr } = spawnSync(process.execPath, ['scripts/seed.ts'], { encoding: 'utf8', env })

  assert.notEqual(status, 0)
  assert.match(stderr, /Set DATABASE_URL to a Postgres URL, such as in \.env \(see \.env\.example\)/)
})
