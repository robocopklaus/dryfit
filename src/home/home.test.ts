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

const rejectsFootprintWith = (room: unknown, expected: string) =>
  assert.rejects(saveRoom(room), error => {
    assert.ok(error instanceof z.ZodError)
    assert.deepEqual(
      error.issues.map(({ path, message }) => ({ path, message })),
      [{ path: ['footprint'], message: expected }]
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

test('a Footprint hiding a loop behind a shallow crossing is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 0],
    [9200, 2800],
    [7000, 2800],
    [7000, -4],
    [6000, -1000]
  ]

  await rejectsFootprintWith({ storeyId, ...kitchen, footprint }, 'Footprint must not intersect itself')
})

test('a Footprint winding around a region twice is rejected', async () => {
  const storeyId = await saveTestStorey()
  const pentagram = [
    [7600, 2800],
    [6777, 267],
    [8931, 1833],
    [6269, 1833],
    [8423, 267]
  ]

  await rejectsFootprintWith({ storeyId, ...kitchen, footprint: pentagram }, 'Footprint must not intersect itself')
})

test('a figure-8 Footprint whose edges cross is rejected', async () => {
  const storeyId = await saveTestStorey()
  const figure8 = [
    [6000, 0],
    [9200, 2000],
    [9200, 0],
    [6000, 2800]
  ]

  await rejectsFootprintWith({ storeyId, ...kitchen, footprint: figure8 }, 'Footprint must not intersect itself')
})

test('a Footprint with all corners on one line is rejected', async () => {
  const storeyId = await saveTestStorey()
  const footprint = [
    [6000, 0],
    [9200, 0],
    [7000, 0]
  ]

  await rejectsFootprintWith({ storeyId, ...kitchen, footprint }, 'Footprint must enclose an area')
})
