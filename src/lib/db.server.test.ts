import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { z } from 'zod'
import { atticStudy, clockwiseFootprint, coveredBalcony, kitchen, livingRoom } from '../../scripts/sample-data.ts'
import type { SavedRoom } from '../domain/index.ts'
import { db, deleteHome, loadHome, loadHomes, saveHome, saveRoom, saveStorey } from './db.server.ts'

after(() => db.$client.end())

interface TestStorey {
  homeId: string
  storeyId: string
}

/** Saves the test Home with its ground floor Storey and returns both ids. */
const saveTestStorey = async (): Promise<TestStorey> => {
  const homeId = await saveHome({ name: 'Test home' })
  return { homeId, storeyId: await saveStorey(homeId, { name: 'Ground floor', elevation: 0 }) }
}

/** Loads the Room with the given id under the test Storey, or undefined when it is not there. */
const loadRoomOf = async ({ homeId, storeyId }: TestStorey, id: string): Promise<SavedRoom | undefined> =>
  (await loadHome(homeId))?.storeys.find(storey => storey.id === storeyId)?.rooms.find(room => room.id === id)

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

/** Whether the error is the database refusing a parent id that matches no row. */
const isUnknownParentError = (error: unknown): boolean =>
  error instanceof Error && /foreign key/.test(String(error.cause))

const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }

test('a saved Room loads back identical', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = await saveRoom(storeyId, kitchen)

  assert.deepEqual(await loadRoomOf(testStorey, id), { id, ...kitchen })
})

test('saving a Room with an existing id replaces it', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = await saveRoom(storeyId, kitchen)
  const pantry = { id, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(storeyId, pantry), id)
  assert.deepEqual(await loadRoomOf(testStorey, id), pantry)
})

test('saving a Room with an unknown id is rejected and writes nothing', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = randomUUID()

  await assert.rejects(saveRoom(storeyId, { id, ...kitchen }), /no Room/)
  assert.equal(await loadRoomOf(testStorey, id), undefined)
})

test('saving a Storey under an unknown Home is rejected and leaves it unchanged', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storey = { name: 'Ground floor', elevation: 0 }
  const id = await saveStorey(homeId, storey)

  await assert.rejects(saveStorey(randomUUID(), { id, ...storey, name: 'Attic' }), isUnknownParentError)
  assert.deepEqual(await loadHome(homeId), { id: homeId, name: 'Test home', storeys: [{ id, ...storey, rooms: [] }] })
})

test('saving a Room under an unknown Storey is rejected and leaves it unchanged', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = await saveRoom(storeyId, kitchen)

  await assert.rejects(saveRoom(randomUUID(), { id, ...kitchen, name: 'Pantry' }), isUnknownParentError)
  assert.deepEqual(await loadRoomOf(testStorey, id), { id, ...kitchen })
})

test('a rejected save leaves the previous version unchanged', async () => {
  const testStorey = await saveTestStorey()
  const { storeyId } = testStorey
  const id = await saveRoom(storeyId, kitchen)

  await rejectsWith(saveRoom(storeyId, { id, ...kitchen, footprint: clockwiseFootprint }), clockwiseIssue)
  assert.deepEqual(await loadRoomOf(testStorey, id), { id, ...kitchen })
})

test('a Home loads with its Storeys ordered by elevation and each Room under its Storey', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const attic = { name: 'Attic', elevation: 2800 }
  const groundFloor = { name: 'Ground floor', elevation: 0 }
  const cellar = { name: 'Cellar', elevation: -2600 }
  const atticId = await saveStorey(homeId, attic)
  const groundFloorId = await saveStorey(homeId, groundFloor)
  const cellarId = await saveStorey(homeId, cellar)
  const studyId = await saveRoom(atticId, atticStudy)
  const livingId = await saveRoom(groundFloorId, livingRoom)
  const kitchenId = await saveRoom(groundFloorId, kitchen)
  const balconyId = await saveRoom(groundFloorId, coveredBalcony)

  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [
      { id: cellarId, ...cellar, rooms: [] },
      {
        id: groundFloorId,
        ...groundFloor,
        rooms: [
          { id: balconyId, ...coveredBalcony },
          { id: kitchenId, ...kitchen },
          { id: livingId, ...livingRoom }
        ]
      },
      { id: atticId, ...attic, rooms: [{ id: studyId, ...atticStudy }] }
    ]
  })
})

test('every Home loads with its id and name, ordered by name', async () => {
  const villaId = await saveHome({ name: 'Villa' })
  const atticFlatId = await saveHome({ name: 'Attic flat' })
  const ids = [villaId, atticFlatId]

  // Other tests save Homes into the same database meanwhile.
  const homes = (await loadHomes()).filter(({ id }) => ids.includes(id))

  assert.deepEqual(homes, [
    { id: atticFlatId, name: 'Attic flat' },
    { id: villaId, name: 'Villa' }
  ])
})

test('after deleting a Home, it no longer loads, nor is it listed', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const groundFloorId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
  await saveRoom(groundFloorId, kitchen)

  await deleteHome(homeId)

  assert.equal(await loadHome(homeId), undefined)
  assert.ok((await loadHomes()).every(({ id }) => id !== homeId))
})

test('a rejected save of a new Room writes nothing', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storey = { name: 'Ground floor', elevation: 0 }
  const storeyId = await saveStorey(homeId, storey)

  await rejectsWith(saveRoom(storeyId, { ...kitchen, footprint: clockwiseFootprint }), clockwiseIssue)
  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [{ id: storeyId, ...storey, rooms: [] }]
  })
})

test('deleting a Home with an unknown id is rejected', async () => {
  await assert.rejects(deleteHome(randomUUID()), /no Home/)
})
