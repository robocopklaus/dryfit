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
  return saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
}

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts saving the Room is rejected with exactly these issues. */
const rejectsWith = (room: unknown, ...issues: Issue[]) =>
  assert.rejects(saveRoom(room), error => {
    assert.ok(error instanceof z.ZodError)
    assert.deepEqual(
      error.issues.map(({ path, message }) => ({ path, message })),
      issues
    )
    return true
  })

const clockwiseIssue = { path: ['footprint'], message: 'footprintMustBeCounterclockwise' }

test('a saved Room loads back identical', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })

  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('saving a Room with an existing id replaces it', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })
  const pantry = { id, storeyId, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(pantry), id)
  assert.deepEqual(await loadRoom(id), pantry)
})

test('saving a Room with an unknown id is rejected and writes nothing', async () => {
  const storeyId = await saveTestStorey()
  const id = randomUUID()

  await assert.rejects(saveRoom({ id, storeyId, ...kitchen }), /no Room/)
  assert.equal(await loadRoom(id), undefined)
})

test('a rejected save leaves the previous version unchanged', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })

  await rejectsWith({ id, storeyId, ...kitchen, footprint: clockwiseFootprint }, clockwiseIssue)
  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('a Home loads with its Storeys ordered by elevation and each Room under its Storey', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const attic = { homeId, name: 'Attic', elevation: 2800 }
  const groundFloor = { homeId, name: 'Ground floor', elevation: 0 }
  const cellar = { homeId, name: 'Cellar', elevation: -2600 }
  const atticId = await saveStorey(attic)
  const groundFloorId = await saveStorey(groundFloor)
  const cellarId = await saveStorey(cellar)
  const study = { storeyId: atticId, ...atticStudy }
  const living = { storeyId: groundFloorId, ...livingRoom }
  const kitchenRoom = { storeyId: groundFloorId, ...kitchen }
  const balcony = { storeyId: groundFloorId, ...coveredBalcony }
  const studyId = await saveRoom(study)
  const livingId = await saveRoom(living)
  const kitchenId = await saveRoom(kitchenRoom)
  const balconyId = await saveRoom(balcony)

  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [
      { id: cellarId, ...cellar, rooms: [] },
      {
        id: groundFloorId,
        ...groundFloor,
        rooms: [
          { id: balconyId, ...balcony },
          { id: kitchenId, ...kitchenRoom },
          { id: livingId, ...living }
        ]
      },
      { id: atticId, ...attic, rooms: [{ id: studyId, ...study }] }
    ]
  })
})

test('after deleting a Home, neither it nor any of its Rooms loads', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const groundFloorId = await saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
  const atticId = await saveStorey({ homeId, name: 'Attic', elevation: 2800 })
  const roomIds = [
    await saveRoom({ storeyId: groundFloorId, ...kitchen }),
    await saveRoom({ storeyId: atticId, ...atticStudy })
  ]

  await deleteHome(homeId)

  assert.equal(await loadHome(homeId), undefined)
  for (const id of roomIds) assert.equal(await loadRoom(id), undefined)
})

test('a rejected save of a new Room writes nothing', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storey = { homeId, name: 'Ground floor', elevation: 0 }
  const storeyId = await saveStorey(storey)

  await rejectsWith({ storeyId, ...kitchen, footprint: clockwiseFootprint }, clockwiseIssue)
  assert.deepEqual(await loadHome(homeId), {
    id: homeId,
    name: 'Test home',
    storeys: [{ id: storeyId, ...storey, rooms: [] }]
  })
})

test('deleting a Home with an unknown id is rejected', async () => {
  await assert.rejects(deleteHome(randomUUID()), /no Home/)
})
