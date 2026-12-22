import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Room } from '../src/domain/index.ts'
import { db, loadHome, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { newDirectory } from './new-directory.ts'
import { clockwiseFootprint, kitchen, kitchenDiner, livingRoom } from './sample-data.ts'
import { sampleHome } from './sample-home.ts'

after(() => db.$client.end())

const directory = newDirectory()
// Beside the files the sample Home is written to, as its Sideboard's model resolves against their directory.
copyFileSync(join(import.meta.dirname, 'sample-sideboard.glb'), join(directory, 'sample-sideboard.glb'))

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
  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.deepEqual(await loadHome(slug), saved)
  return stderr
}

/** The Kitchen as measured on site, 10 mm lower than drawn. */
const measuredKitchen: Room = {
  ...kitchen,
  ceiling: kitchen.ceiling.map(face => face.map(([x, y]) => [x, y, 2440]))
}

/**
 * Saves the Room on the first Storey of the saved Home, in place of the one of the same name if there is one, as `pnpm
 * save room` does.
 */
const saveOver = async (slug: string, room: Room) => {
  const [storey] = (await loadHome(slug))?.storeys ?? []
  assert.ok(storey)
  await saveRoom(storey.id, { ...room, id: storey.rooms.find(({ name }) => name === room.name)?.id })
}

interface Refusal {
  message: string
  where: string
  saved: unknown
}

const replaceHint = 'Copy each saved value into the file, or seed with --replace to discard it.'

/** Seeds the document over the test Home, asserts it was refused as it was, and returns each value the report lists. */
const refusalsOf = async (home: TestHome, document: unknown): Promise<Refusal[]> => {
  const lines = (await failedReport(home, document)).split('\n')
  assert.deepEqual(lines.slice(-2), [replaceHint, ''])
  const refusals: Refusal[] = []
  for (let i = 0; i < lines.length - 2; i += 3) {
    const [message = '', where = '', saved = ''] = lines.slice(i, i + 3)
    assert.match(message, /^✖ /)
    assert.match(where, /^  → /)
    assert.match(saved, /^  saved: /)
    refusals.push({ message: message.slice(2), where: where.slice(4), saved: JSON.parse(saved.slice(9)) })
  }
  return refusals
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

test('seeding a Home again with --replace replaces the one saved before, whatever it holds', async () => {
  const { name, slug } = testHome()
  seed(homeWith(name, [kitchen]))

  const { status } = seed(homeWith(name, [kitchenDiner]), '--replace')

  assert.equal(status, 0)
  assert.deepEqual(await roomNamesOf(slug), [['Kitchen-diner']])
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

  // The database stores no NUL character in text, which no schema rules out. The Name is the saved Kitchen's, so only
  // --replace lets the seed reach the database.
  const document = homeWith(home.name, [kitchenDiner, { ...kitchen, name: 'Kitchen\u0000' }])
  const report = await failedReport(home, document, '--replace')

  assert.match(report, /Failed query/)
})

test('a Room saved since the file was seeded keeps the file from being seeded over it, with the saved Room in the report', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))
  await saveOver(home.slug, measuredKitchen)

  assert.deepEqual(await refusalsOf(home, homeWith(home.name, [kitchen])), [
    { message: 'The saved value differs', where: 'at storeys[0].rooms[0]', saved: measuredKitchen }
  ])
})

test('a Room only saved keeps the file from being seeded, with its Name, its Storey and the list it belongs in', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchenDiner]))
  await saveOver(home.slug, kitchen)

  assert.deepEqual(await refusalsOf(home, homeWith(home.name, [kitchenDiner])), [
    { message: 'Only saved', where: 'Kitchen on Ground floor, in storeys[0].rooms', saved: kitchen }
  ])
})

test('a Storey elevation saved since the file was seeded keeps the file from being seeded over it', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))
  const saved = await loadHome(home.slug)
  assert.ok(saved?.storeys[0])
  await saveStorey(saved.id, { id: saved.storeys[0].id, name: 'Ground floor', elevation: 40 })

  assert.deepEqual(await refusalsOf(home, homeWith(home.name, [kitchen])), [
    { message: 'The saved value differs', where: 'at storeys[0].elevation', saved: 40 }
  ])
})

test('a Storey only saved keeps the file from being seeded, with the saved Storey and its Rooms', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))
  const saved = await loadHome(home.slug)
  assert.ok(saved)
  await saveRoom(await saveStorey(saved.id, { name: 'Cellar', elevation: -2400 }), livingRoom)

  assert.deepEqual(await refusalsOf(home, homeWith(home.name, [kitchen])), [
    {
      message: 'Only saved',
      where: 'Cellar, in storeys',
      saved: { name: 'Cellar', elevation: -2400, rooms: [livingRoom] }
    }
  ])
})

test('a Storey renamed only in case since the file was seeded keeps the file from being seeded over it', async () => {
  const home = testHome()
  seed(homeWith(home.name, [kitchen]))
  const saved = await loadHome(home.slug)
  assert.ok(saved?.storeys[0])
  await saveStorey(saved.id, { id: saved.storeys[0].id, name: 'Ground Floor', elevation: 0 })

  assert.deepEqual(await refusalsOf(home, homeWith(home.name, [kitchen])), [
    { message: 'The saved value differs', where: 'at storeys[0].name', saved: 'Ground Floor' }
  ])
})

test('a Ground level saved since the file was seeded keeps the file from being seeded over it', async () => {
  const home = testHome()
  const document = { ...homeWith(home.name, [kitchen]), groundLevel: -1100 }
  seed(document)
  const saved = await loadHome(home.slug)
  assert.ok(saved)
  await saveHome({ id: saved.id, name: home.name, groundLevel: -800 })

  assert.deepEqual(await refusalsOf(home, document), [
    { message: 'The saved value differs', where: 'at groundLevel', saved: -800 }
  ])
})

test('a file that only adds a Room and a Storey to the saved Home is seeded, as nothing saved differs from it', async () => {
  const { name, slug } = testHome()
  const [cellar, groundFloor, attic] = sampleHome.storeys
  assert.ok(cellar && groundFloor && attic)
  const groundFloorRooms = groundFloor.rooms.filter(room => room.name !== kitchenDiner.name)
  assert.equal(groundFloorRooms.length, groundFloor.rooms.length - 1)
  seed({ ...sampleHome, name, storeys: [cellar, { ...groundFloor, rooms: groundFloorRooms }, attic] })

  const { status, stderr } = seed({
    ...sampleHome,
    name,
    storeys: [...sampleHome.storeys, { name: 'Loft', elevation: 5600, rooms: [] }]
  })

  assert.equal(stderr, '')
  assert.equal(status, 0)
  assert.deepEqual(await roomNamesOf(slug), [
    ['Storage room'],
    ['Balcony', 'Kitchen', 'Kitchen-diner', 'Living room'],
    ['Bedroom', 'Study'],
    []
  ])
})

test('the seed command without DATABASE_URL names the variable and where to set it', () => {
  // oxlint-disable-next-line node/no-process-env -- the child needs the whole environment but the variable
  const env = { ...process.env, DATABASE_URL: undefined }

  const { status, stderr } = spawnSync(process.execPath, ['scripts/seed.ts'], { encoding: 'utf8', env })

  assert.notEqual(status, 0)
  assert.match(stderr, /Set DATABASE_URL to a Postgres URL, such as in \.env \(see \.env\.example\)/)
})
