import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { after, test } from 'node:test'
import { db, loadHome, saveHome, saveStorey } from '../src/lib/db.server.ts'
import { clockwiseFootprint, kitchen } from './sample-data.ts'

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

const save = (kind: string, document: unknown) =>
  spawnSync(process.execPath, ['scripts/save.ts', kind], { input: JSON.stringify(document), encoding: 'utf8' })

test('the save command prints the id of a saved Room', async () => {
  const { homeId, storeyId } = await saveTestStorey()

  const { status, stdout } = save('room', { storeyId, ...kitchen })

  assert.equal(status, 0)
  const id = stdout.trim()
  assert.deepEqual((await loadHome(homeId))?.storeys[0]?.rooms, [{ id, ...kitchen }])
})

test('the save command exits non-zero with the error path when a document is invalid', () => {
  const { status, stdout, stderr } = save('storey', { name: 'Attic', elevation: 2800 })

  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.match(stderr, /homeId/)
})

test('the save command prints every error of an invalid Room', async () => {
  const room = { storeyId: (await saveTestStorey()).storeyId, ...kitchen, footprint: clockwiseFootprint, name: '' }

  const { status, stdout, stderr } = save('room', room)

  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.match(stderr, /footprintMustBeCounterclockwise[^]*at footprint/)
  assert.match(stderr, /at name/)
})
