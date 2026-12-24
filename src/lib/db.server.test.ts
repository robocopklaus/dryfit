import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { z } from 'zod'
import { atticStudy, lightOak, oak, sageGreenPaint, whitePaint } from '../../scripts/sample-attic.ts'
import { clockwiseFootprint, coveredBalcony, kitchen, livingRoom } from '../../scripts/sample-data.ts'
import type { SavedRoom } from '../domain/index.ts'
import { db, deleteHome, loadHome, loadHomes, saveHome, saveRoom, saveStorey } from './db.server.ts'

after(() => db.$client.end())

interface TestHome {
  id: string
  name: string
  slug: string
}

/** Saves a Home under a name no other test uses, as no two Homes share a name. */
const saveTestHome = async (): Promise<TestHome> => {
  const key = randomUUID()
  const name = `Test home ${key}`
  return { id: await saveHome({ name }), name, slug: `test-home-${key}` }
}

interface TestStorey {
  home: TestHome
  storeyId: string
}

/** Saves a test Home with its ground floor Storey and returns both. */
const saveTestStorey = async (): Promise<TestStorey> => {
  const home = await saveTestHome()
  return { home, storeyId: await saveStorey(home.id, { name: 'Ground floor', elevation: 0 }) }
}

/** Loads the Room with the given id under the test Storey, or undefined when it is not there. */
const loadRoomOf = async ({ home, storeyId }: TestStorey, id: string): Promise<SavedRoom | undefined> =>
  (await loadHome(home.slug))?.storeys.find(storey => storey.id === storeyId)?.rooms.find(room => room.id === id)

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the save is rejected with exactly these issues. */
const rejectsWith = (save: Promise<string>, ...issues: Issue[]) =>
  assert.rejects(save, error => {
    assert.ok(error instanceof z.ZodError)
    assert.deepEqual(
      error.issues.map(({ path, message }) => ({ path, message })),
      issues
    )
    return true
  })

/** Whether the error is the database refusing a name its parent already holds. */
const isTakenNameError = (error: unknown): boolean => error instanceof Error && /unique/.test(String(error.cause))

const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }

const savedKitchen = (id: string): SavedRoom => ({ id, slug: 'kitchen', ...kitchen, furnishings: [] })

test('a saved Room loads back identical, with its slug', async () => {
  const testStorey = await saveTestStorey()
  const id = await saveRoom(testStorey.storeyId, kitchen)

  assert.deepEqual(await loadRoomOf(testStorey, id), savedKitchen(id))
})

test('saving a Room with an existing id replaces it', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = await saveRoom(storeyId, kitchen)
  const pantry = { id, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(storeyId, pantry), id)
  assert.deepEqual(await loadRoomOf(testStorey, id), { ...pantry, slug: 'pantry', furnishings: [] })
})

test("the Finishes of a Room's Floor, Walls, Ceiling and Fixtures load back, and are gone once the Room is saved again without them", async () => {
  const testStorey = await saveTestStorey()
  const finishes = {
    floorFinish: lightOak,
    wallFinish: whitePaint,
    ceilingFinish: whitePaint,
    edges: kitchen.edges.map((edge, i) => (i === 3 ? { kind: 'wall', finish: sageGreenPaint } : edge)),
    fixtures: kitchen.fixtures.map(fixture => ({ ...fixture, finish: oak }))
  }
  const id = await saveRoom(testStorey.storeyId, { ...kitchen, ...finishes })
  assert.deepEqual(await loadRoomOf(testStorey, id), { ...savedKitchen(id), ...finishes })

  await saveRoom(testStorey.storeyId, { id, ...kitchen })
  assert.deepEqual(await loadRoomOf(testStorey, id), savedKitchen(id))
})

test('saving a Room with an unknown id is rejected and writes nothing', async () => {
  const testStorey = await saveTestStorey()
  const id = randomUUID()

  await assert.rejects(saveRoom(testStorey.storeyId, { id, ...kitchen }), /no Room/)
  assert.equal(await loadRoomOf(testStorey, id), undefined)
})

test('saving a Storey under an unknown Home is rejected and leaves it unchanged', async () => {
  const home = await saveTestHome()
  const storey = { name: 'Ground floor', elevation: 0 }
  const id = await saveStorey(home.id, storey)

  await assert.rejects(saveStorey(randomUUID(), { id, ...storey, name: 'Attic' }), /no Storey/)
  assert.deepEqual(await loadHome(home.slug), {
    ...home,
    products: [],
    storeys: [{ id, slug: 'ground-floor', ...storey, rooms: [] }]
  })
})

test('saving a Room under an unknown Storey is rejected and leaves it unchanged', async () => {
  const testStorey = await saveTestStorey()
  const id = await saveRoom(testStorey.storeyId, kitchen)

  await assert.rejects(saveRoom(randomUUID(), { id, ...kitchen, name: 'Pantry' }), /no Room/)
  assert.deepEqual(await loadRoomOf(testStorey, id), savedKitchen(id))
})

test('saving a Storey with its id under another Home is rejected and leaves it where and as it was', async () => {
  const home = await saveTestHome()
  const otherHome = await saveTestHome()
  const storey = { name: 'Ground floor', elevation: 0 }
  const id = await saveStorey(home.id, storey)

  await assert.rejects(saveStorey(otherHome.id, { id, ...storey, name: 'Attic' }), /no Storey/)
  assert.deepEqual(await loadHome(home.slug), {
    ...home,
    products: [],
    storeys: [{ id, slug: 'ground-floor', ...storey, rooms: [] }]
  })
  assert.deepEqual((await loadHome(otherHome.slug))?.storeys, [])
})

test('saving a Room with its id under another Storey is rejected and leaves it where and as it was', async () => {
  const testStorey = await saveTestStorey()
  const otherStorey = await saveTestStorey()
  const id = await saveRoom(testStorey.storeyId, kitchen)

  await assert.rejects(saveRoom(otherStorey.storeyId, { id, ...kitchen, name: 'Pantry' }), /no Room/)
  assert.deepEqual(await loadRoomOf(testStorey, id), savedKitchen(id))
  assert.deepEqual((await loadHome(otherStorey.home.slug))?.storeys[0]?.rooms, [])
})

test('a rejected save leaves the previous version unchanged', async () => {
  const testStorey = await saveTestStorey()
  const id = await saveRoom(testStorey.storeyId, kitchen)

  await rejectsWith(saveRoom(testStorey.storeyId, { id, ...kitchen, footprint: clockwiseFootprint }), clockwiseIssue)
  assert.deepEqual(await loadRoomOf(testStorey, id), savedKitchen(id))
})

test('a Home loads by its slug, with its Storeys ordered by elevation and each Room under its Storey', async () => {
  const home = await saveTestHome()
  const attic = { name: 'Attic', elevation: 2800 }
  const groundFloor = { name: 'Ground floor', elevation: 0 }
  const cellar = { name: 'Cellar', elevation: -2600 }
  const atticId = await saveStorey(home.id, attic)
  const groundFloorId = await saveStorey(home.id, groundFloor)
  const cellarId = await saveStorey(home.id, cellar)
  const studyId = await saveRoom(atticId, atticStudy)
  const livingId = await saveRoom(groundFloorId, livingRoom)
  const kitchenId = await saveRoom(groundFloorId, kitchen)
  const balconyId = await saveRoom(groundFloorId, coveredBalcony)

  assert.deepEqual(await loadHome(home.slug), {
    ...home,
    products: [],
    storeys: [
      { id: cellarId, slug: 'cellar', ...cellar, rooms: [] },
      {
        id: groundFloorId,
        slug: 'ground-floor',
        ...groundFloor,
        rooms: [
          { id: balconyId, slug: 'balcony', ...coveredBalcony, furnishings: [] },
          savedKitchen(kitchenId),
          { id: livingId, slug: 'living-room', ...livingRoom, furnishings: [] }
        ]
      },
      {
        id: atticId,
        slug: 'attic',
        ...attic,
        rooms: [{ id: studyId, slug: 'study', ...atticStudy, furnishings: [] }]
      }
    ]
  })
})

test('a Home loads with its Ground level, and without one once saved again without it', async () => {
  const { id, name, slug } = await saveTestHome()
  await saveHome({ id, name, groundLevel: -300 })
  assert.deepEqual(await loadHome(slug), { id, slug, name, groundLevel: -300, products: [], storeys: [] })

  await saveHome({ id, name })

  assert.deepEqual(await loadHome(slug), { id, slug, name, products: [], storeys: [] })
})

test('every Home loads with its id, slug and name, ordered by name', async () => {
  const villaId = await saveHome({ name: 'Villa' })
  const atticFlatId = await saveHome({ name: 'Attic flat' })
  const ids = [villaId, atticFlatId]

  // Other tests save Homes into the same database meanwhile.
  const homes = (await loadHomes()).filter(({ id }) => ids.includes(id))

  assert.deepEqual(homes, [
    { id: atticFlatId, slug: 'attic-flat', name: 'Attic flat' },
    { id: villaId, slug: 'villa', name: 'Villa' }
  ])
})

test('after deleting a Home, it no longer loads, nor is it listed', async () => {
  const { home, storeyId } = await saveTestStorey()
  await saveRoom(storeyId, kitchen)

  await deleteHome(home.id)

  assert.equal(await loadHome(home.slug), undefined)
  assert.ok((await loadHomes()).every(({ id }) => id !== home.id))
})

test('a rejected save of a new Room writes nothing', async () => {
  const { home, storeyId } = await saveTestStorey()

  await rejectsWith(saveRoom(storeyId, { ...kitchen, footprint: clockwiseFootprint }), clockwiseIssue)
  assert.deepEqual(await loadHome(home.slug), {
    ...home,
    products: [],
    storeys: [{ id: storeyId, slug: 'ground-floor', name: 'Ground floor', elevation: 0, rooms: [] }]
  })
})

test('deleting a Home with an unknown id is rejected', async () => {
  await assert.rejects(deleteHome(randomUUID()), /no Home/)
})

test('a Home whose name differs from a saved one only in case and punctuation is rejected', async () => {
  const { name } = await saveTestHome()

  await assert.rejects(saveHome({ name: `${name.toUpperCase()}!` }), isTakenNameError)
})

test('a Storey whose name its Home already holds is rejected, but another Home may hold it too', async () => {
  const { home } = await saveTestStorey()
  const otherHome = await saveTestHome()

  await assert.rejects(saveStorey(home.id, { name: 'ground  floor', elevation: 2800 }), isTakenNameError)
  await saveStorey(otherHome.id, { name: 'Ground floor', elevation: 0 })
})

test('a Room whose name its Storey already holds is rejected, but another Storey may hold it too', async () => {
  const { home, storeyId } = await saveTestStorey()
  const atticId = await saveStorey(home.id, { name: 'Attic', elevation: 2800 })
  await saveRoom(storeyId, kitchen)

  await assert.rejects(saveRoom(storeyId, { ...kitchen, name: 'kitchen' }), isTakenNameError)
  await saveRoom(atticId, kitchen)
})

test('a renamed Home loads by the slug of its new name, and no longer by the old one', async () => {
  const home = await saveTestHome()
  const key = randomUUID()

  await saveHome({ id: home.id, name: `Renamed home ${key}` })

  assert.equal((await loadHome(`renamed-home-${key}`))?.id, home.id)
  assert.equal(await loadHome(home.slug), undefined)
})
