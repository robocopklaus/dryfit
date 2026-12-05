import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { after, test } from 'node:test'
import { db } from '../src/db.ts'
import { kitchen, saveTestStorey } from '../src/home/test-data.ts'
import { loadRoom } from '../src/home/index.ts'

after(() => db.$client.end())

const save = (kind: string, document: unknown) =>
  spawnSync(process.execPath, ['scripts/save.ts', kind], { input: JSON.stringify(document), encoding: 'utf8' })

test('the save command prints the id of a saved Room', async () => {
  const room = { storeyId: await saveTestStorey(), ...kitchen }

  const { status, stdout } = save('room', room)

  assert.equal(status, 0)
  const id = stdout.trim()
  assert.deepEqual(await loadRoom(id), { id, ...room })
})

test('the save command exits non-zero with the error path when a document is invalid', () => {
  const { status, stdout, stderr } = save('storey', { name: 'Attic', elevation: 2800 })

  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.match(stderr, /homeId/)
})

test('the save command prints every error of an invalid Room', async () => {
  const footprint = [
    [6000, 0],
    [6000, 2800],
    [9200, 2800],
    [9200, 0]
  ]
  const room = { storeyId: await saveTestStorey(), ...kitchen, footprint, name: '' }

  const { status, stdout, stderr } = save('room', room)

  assert.notEqual(status, 0)
  assert.equal(stdout, '')
  assert.match(stderr, /counterclockwise[^]*at footprint/)
  assert.match(stderr, /at name/)
})
