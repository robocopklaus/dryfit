import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { after, test } from 'node:test'
import { db } from '../src/db.ts'
import { loadRoom, saveHome, saveStorey } from '../src/home.ts'

after(() => db.$client.end())

const save = (kind: string, document: unknown) =>
  spawnSync(process.execPath, ['scripts/save.ts', kind], { input: JSON.stringify(document), encoding: 'utf8' })

test('the save command prints the id of a saved Room', async () => {
  const homeId = await saveHome({ name: 'Test home' })
  const storeyId = await saveStorey({ homeId, name: 'Attic', elevation: 2800 })
  const room = {
    storeyId,
    name: 'Box room',
    footprint: [
      [0, 0],
      [2000, 0],
      [2000, 1500],
      [0, 1500]
    ],
    ceiling: [
      [
        [0, 0, 2000],
        [2000, 0, 2000],
        [2000, 1500, 2000],
        [0, 1500, 2000]
      ]
    ]
  }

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
