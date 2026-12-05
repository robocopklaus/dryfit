import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { db } from '../db.ts'
import { kitchen, saveTestStorey } from './test-data.ts'
import { loadRoom, saveRoom } from './index.ts'

after(() => db.$client.end())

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
