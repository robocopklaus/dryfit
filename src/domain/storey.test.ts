import assert from 'node:assert/strict'
import { test } from 'node:test'
import { storeySchema } from './index.ts'

test('a Storey that names its Home is rejected, as its position in the Home says that', () => {
  const { error } = storeySchema.safeParse({
    homeId: '00000000-0000-4000-8000-000000000000',
    name: 'Attic',
    elevation: 2800
  })

  assert.deepEqual(
    error?.issues.map(({ path, message }) => ({ path, message })),
    [{ path: [], message: 'Unrecognized key: "homeId"' }]
  )
})
