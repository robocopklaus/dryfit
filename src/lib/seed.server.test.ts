// First, as it sets which file the database layer opens.
import '../../scripts/test-database.ts'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { z } from 'zod'
import { sampleHome } from '../../scripts/sample-home.ts'
import { slugOf, type WholeHome } from '../domain/index.ts'
import { loadHome } from './db.server.ts'
import { modelField } from './seed-result.server.ts'
import { answerSeed } from './seed.server.ts'

const token = 'a-token-of-this-test'

/** A request to seed with the Authorization header, or without one. */
const requestWith = (authorization: string | undefined, body: BodyInit): Request =>
  new Request('http://localhost/seed', {
    method: 'POST',
    headers: authorization === undefined ? {} : { authorization },
    body
  })

const invalidSchema = z.strictObject({
  outcome: z.literal('invalid'),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }))
})

/** Sends the document with the sample Sideboard's model, or without one, and asserts it is refused with the issue alone. */
const assertRefused = async (
  document: unknown,
  model: Blob | undefined,
  path: (string | number)[],
  message: string
): Promise<void> => {
  const body = new FormData()
  body.set('home', JSON.stringify(document))
  if (model) body.set(modelField('sample-sideboard.glb'), model)
  const response = await answerSeed(requestWith(`Bearer ${token}`, body), token)
  assert.equal(response.status, 422)
  assert.deepEqual(invalidSchema.parse(await response.json()).issues, [{ path, message }])
}

test('a DryFit checks the Home and its models itself, whatever the sender checked, and saves nothing', async () => {
  const home: WholeHome = { ...sampleHome, name: `Test home ${randomUUID()}` }
  const modelPath = ['products', 0, 'model']

  await assertRefused(
    { ...home, storeys: 'none' },
    undefined,
    ['storeys'],
    'Invalid input: expected array, received string'
  )
  await assertRefused(home, undefined, modelPath, 'Error: The request holds no model sample-sideboard.glb')
  await assertRefused(home, new Blob(['no GLB, but text']), modelPath, 'Error: Invalid glTF 2.0 binary.')
  assert.equal(loadHome(slugOf(home.name)), undefined)
})

/** The status a DryFit with the token, or without one, answers a request that holds no Home. */
const statusOf = async (authorization: string | undefined, serverToken?: string): Promise<number> =>
  (await answerSeed(requestWith(authorization, 'no form'), serverToken)).status

test('a missing or wrong token is answered 401, and any 403 where none is set, whatever the request holds', async () => {
  assert.equal(await statusOf(undefined, token), 401)
  assert.equal(await statusOf('Bearer wrong', token), 401)
  assert.equal(await statusOf(token, token), 401)
  assert.equal(await statusOf(undefined), 403)
  assert.equal(await statusOf('Bearer '), 403)
  assert.equal(await statusOf('Bearer undefined'), 403)
})
