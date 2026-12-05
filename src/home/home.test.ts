import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { z } from 'zod'
import { db } from '../db.ts'
import { clockwiseFootprint, kitchen, saveTestStorey } from './sample-data.ts'
import { loadRoom, saveRoom } from './index.ts'

after(() => db.$client.end())

const rejectsAt = (room: unknown, ...paths: PropertyKey[][]) =>
  assert.rejects(saveRoom(room), error => {
    assert.ok(error instanceof z.ZodError)
    assert.deepEqual(
      error.issues.map(({ path }) => path),
      paths
    )
    return true
  })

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

test('a self-intersecting Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 2800],
    [9200, 0],
    [6000, 2800]
  ]

  await rejectsAt({ storeyId, ...kitchen, footprint }, ['footprint'])
})

test('a clockwise Footprint is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsAt({ storeyId, ...kitchen, footprint: clockwiseFootprint }, ['footprint'])
})

test('a Footprint with fewer than three corners is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 0]
  ]

  await rejectsAt({ storeyId, ...kitchen, footprint }, ['footprint'])
})

/** A Footprint whose fifth corner pokes the given depth through its first Wall. */
const footprintPokingThroughWall = (depth: number) => [
  [6000, 0],
  [9200, 0],
  [9200, 2800],
  [7000, 2800],
  [7000, -depth]
]

test('a Footprint intersecting itself by less than 5 mm passes', async () => {
  const room = { storeyId: await saveTestStorey(), ...kitchen, footprint: footprintPokingThroughWall(4) }
  const id = await saveRoom(room)

  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('a Footprint intersecting itself by more than 5 mm is rejected', async () => {
  const storeyId = await saveTestStorey()

  await rejectsAt({ storeyId, ...kitchen, footprint: footprintPokingThroughWall(6) }, ['footprint'])
})

test('a rejected save reports every problem and leaves the previous version unchanged', async () => {
  const storeyId = await saveTestStorey()
  const id = await saveRoom({ storeyId, ...kitchen })

  await rejectsAt({ id, storeyId, ...kitchen, footprint: clockwiseFootprint, name: '' }, ['footprint'], ['name'])
  assert.deepEqual(await loadRoom(id), { id, storeyId, ...kitchen })
})

test('a Footprint with an edge shorter than 5 mm is rejected', async () => {
  const storeyId = await saveTestStorey()
  const repeatedCorner = [
    [6000, 0],
    [9200, 0],
    [9200, 0],
    [9200, 2800],
    [6000, 2800]
  ]
  const shortEdge = [
    [6000, 0],
    [9200, 0],
    [9200, 4],
    [9200, 2800],
    [6000, 2800]
  ]

  await rejectsAt({ storeyId, ...kitchen, footprint: repeatedCorner }, ['footprint'])
  await rejectsAt({ storeyId, ...kitchen, footprint: shortEdge }, ['footprint'])
})
