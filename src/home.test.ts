import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { db } from './db.ts'
import { loadRoom, saveHome, saveRoom, saveStorey } from './home.ts'

after(() => db.$client.end())

const saveGroundFloor = async (): Promise<string> => {
  const homeId = await saveHome({ name: 'Test home' })
  return saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
}

const kitchen = {
  name: 'Kitchen',
  footprint: [
    [6000, 0],
    [9200, 0],
    [9200, 2800],
    [6000, 2800]
  ],
  ceiling: [
    [
      [6000, 0, 2450],
      [9200, 0, 2450],
      [9200, 2800, 2450],
      [6000, 2800, 2450]
    ]
  ]
}

test('a saved Room loads back identical', async () => {
  const storeyId = await saveGroundFloor()
  const id = await saveRoom({ storeyId, ...kitchen })

  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('saving a Room with an existing id replaces it', async () => {
  const storeyId = await saveGroundFloor()
  const id = await saveRoom({ storeyId, ...kitchen })
  const pantry = { id, storeyId, ...kitchen, name: 'Pantry' }

  assert.equal(await saveRoom(pantry), id)
  assert.deepEqual(await loadRoom(id), pantry)
})
