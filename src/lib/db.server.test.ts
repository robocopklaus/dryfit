import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { z } from 'zod'
import { atticStudy, clockwiseFootprint, coveredBalcony, kitchen, livingRoom } from '../../scripts/sample-data.ts'
import { db, deleteHome, loadHome, loadRoom, saveHome, saveRoom, saveStorey } from './db.server.ts'

after(() => db.$client.end())

/** Saves the test Home with its ground floor Storey and returns the Storey's id. */
const saveTestStorey = async (): Promise<string> => {
  const homeId = await saveHome({ name: 'Test home' })
  return saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
}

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
  const storeyId = await saveTestStorey()
  const id = await saveRoom(storeyId, kitchen)

  assert.deepEqual(await loadRoom(id), { id, ...kitchen })
})

test('saving a Room with an existing id replaces it', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom(storeyId, kitchen)
  const pantry = { id, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(storeyId, pantry), id)
  assert.deepEqual(await loadRoom(id), pantry)
})

test('saving a Room with an unknown id is rejected and writes nothing', async () => {
  const storeyId = await saveTestStorey()
  const id = randomUUID()

  await assert.rejects(saveRoom(storeyId, { id, ...kitchen }), /no Room/)
  assert.equal(await loadRoom(id), undefined)
})

test('saving a Storey under an unknown Home is rejected and leaves it unchanged', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storey = { name: 'Ground floor', elevation: 0 }
  const id = await saveStorey(homeId, storey)

  await assert.rejects(saveStorey(randomUUID(), { id, ...storey, name: 'Attic' }), isUnknownParentError)
  assert.deepEqual(await loadHome(homeId), { id: homeId, name: 'Test home', storeys: [{ id, ...storey, rooms: [] }] })
})

test('saving a Room under an unknown Storey is rejected and leaves it unchanged', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom(storeyId, kitchen)

  await assert.rejects(saveRoom(randomUUID(), { id, ...kitchen, name: 'Pantry' }), isUnknownParentError)
  assert.deepEqual(await loadRoom(id), { id, ...kitchen })
})

test('a rejected save leaves the previous version unchanged', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom(storeyId, kitchen)

  await rejectsWith(saveRoom(storeyId, { id, ...kitchen, footprint: clockwiseFootprint }), clockwiseIssue)
  assert.deepEqual(await loadRoom(id), { id, ...kitchen })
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

test('after deleting a Home, neither it nor any of its Rooms loads', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const groundFloorId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
  const atticId = await saveStorey(homeId, { name: 'Attic', elevation: 2800 })
  const roomIds = [await saveRoom(groundFloorId, kitchen), await saveRoom(atticId, atticStudy)]

  await deleteHome(homeId)

  assert.equal(await loadHome(homeId), undefined)
  for (const id of roomIds) assert.equal(await loadRoom(id), undefined)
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
