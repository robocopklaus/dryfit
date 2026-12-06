import assert from 'node:assert/strict'
import { test } from 'node:test'
import { storeySchema } from './index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Storey is rejected with exactly these issues. */
const rejectsWith = (storey: unknown, ...issues: Issue[]): void => {
  const { error } = storeySchema.safeParse(storey)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

test('a Storey that names its Home is rejected, as its position in the Home says that', () => {
  rejectsWith(
    { homeId: '00000000-0000-4000-8000-000000000000', name: 'Attic', elevation: 2800 },
    { path: [], message: 'Unrecognized key: "homeId"' }
  )
})
