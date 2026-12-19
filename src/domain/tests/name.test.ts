import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { z } from 'zod'
import { kitchen } from '../../../scripts/sample-data.ts'
import { homeSchema, roomSchema, slugOf, storeySchema } from '../index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the schema rejects the value with exactly these issues. */
const rejectsWith = (schema: z.ZodType, value: unknown, ...issues: Issue[]): void => {
  const { error } = schema.safeParse(value)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

const nameIssue = { path: ['name'], message: 'nameMustContainLetterOrDigit' }

test('a slug keeps the letters and digits of a name, lowercased, joined by single hyphens', () => {
  assert.equal(slugOf('Living room'), 'living-room')
  assert.equal(slugOf(' Bad (OG) '), 'bad-og')
  assert.equal(slugOf('Wohn-/Essbereich'), 'wohn-essbereich')
  assert.equal(slugOf('Bedroom 2'), 'bedroom-2')
})

test('a slug keeps letters outside the Latin alphabet as they are', () => {
  assert.equal(slugOf('Küche'), 'küche')
  assert.equal(slugOf('寝室'), '寝室')
})

test('a slug keeps the marks that letters carry in their script', () => {
  assert.equal(
    slugOf('\u0939\u093f\u0928\u094d\u0926\u0940 \u0915\u092e\u0930\u093e'),
    '\u0939\u093f\u0928\u094d\u0926\u0940-\u0915\u092e\u0930\u093e'
  )
  assert.equal(slugOf('\u0130stanbul'), 'i\u0307stanbul')
})

test('a name with a letter written as a base letter and a combining mark has the slug of its single-letter form', () => {
  assert.equal(slugOf('Ku\u0308che'), 'k\u00fcche')
})

test('a Home, a Storey or a Room whose name holds no letter or digit is rejected', () => {
  rejectsWith(homeSchema, { name: ' – ' }, nameIssue)
  rejectsWith(storeySchema, { name: '()', elevation: 0 }, nameIssue)
  rejectsWith(roomSchema, { ...kitchen, name: '' }, nameIssue)
})

test('a name with a single letter or digit passes', () => {
  assert.equal(homeSchema.parse({ name: '(A)' }).name, '(A)')
  assert.equal(storeySchema.parse({ name: '1', elevation: 0 }).name, '1')
})
