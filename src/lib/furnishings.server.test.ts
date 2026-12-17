import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { kitchen } from '../../scripts/sample-data.ts'
import { pantry, readingCorner, sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import type { SavedFurnishing } from '../domain/index.ts'
import { db, deleteHome, loadHome, saveFurnishing, saveHome, saveProduct, saveRoom, saveStorey } from './db.server.ts'

after(() => db.$client.end())

interface TestRoom {
  homeId: string
  slug: string
  storeyId: string
  roomId: string
}

/** Saves the Kitchen as the only Room of a Home under a name no other test uses, as no two Homes share a name. */
const saveTestRoom = async (): Promise<TestRoom> => {
  const key = randomUUID()
  const homeId = await saveHome({ name: `Test home ${key}` })
  const storeyId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
  return { homeId, slug: `test-home-${key}`, storeyId, roomId: await saveRoom(storeyId, kitchen) }
}

/** The saved Furnishings of the test Room. */
const furnishingsOf = async ({ slug }: TestRoom): Promise<SavedFurnishing[] | undefined> =>
  (await loadHome(slug))?.storeys[0]?.rooms[0]?.furnishings

/** Whether the error is the database refusing a name its parent already holds. */
const isTakenNameError = (error: unknown): boolean => error instanceof Error && /unique/.test(String(error.cause))

const [sideboard, armchair] = sampleProducts
assert.ok(sideboard && armchair)

/** The Sideboard as a Dresser, narrower and without a colour. */
const dresser = { name: 'Dresser', width: 1000, depth: 420, height: 740 }

test('a Home loads with its Products ordered by Name, each with its slug, and a colour only where it has one', async () => {
  const testRoom = await saveTestRoom()
  const sideboardId = await saveProduct(testRoom.homeId, sideboard)
  const armchairId = await saveProduct(testRoom.homeId, armchair)

  assert.deepEqual((await loadHome(testRoom.slug))?.products, [
    { id: armchairId, slug: 'armchair', ...armchair },
    { id: sideboardId, slug: 'sideboard', ...sideboard }
  ])
})

test('a Room loads with its Furnishings ordered by Name, each with its slug and Pieces', async () => {
  const testRoom = await saveTestRoom()
  const sideboardsId = await saveFurnishing(testRoom.roomId, sideboards)
  const readingCornerId = await saveFurnishing(testRoom.roomId, readingCorner)

  assert.deepEqual(await furnishingsOf(testRoom), [
    { id: readingCornerId, slug: 'reading-corner', ...readingCorner },
    { id: sideboardsId, slug: 'sideboards', ...sideboards }
  ])
})

test('saving a Room saves none of the Furnishings it lists, as they are saved apart', async () => {
  const testRoom = await saveTestRoom()

  await saveRoom(testRoom.storeyId, { ...kitchen, id: testRoom.roomId, furnishings: [pantry] })

  assert.deepEqual(await furnishingsOf(testRoom), [])
})

test('saving a Product or a Furnishing with an existing id replaces it', async () => {
  const testRoom = await saveTestRoom()
  const productId = await saveProduct(testRoom.homeId, sideboard)
  const furnishingId = await saveFurnishing(testRoom.roomId, sideboards)

  assert.equal(await saveProduct(testRoom.homeId, { id: productId, ...dresser }), productId)
  assert.equal(await saveFurnishing(testRoom.roomId, { id: furnishingId, ...pantry }), furnishingId)
  assert.deepEqual((await loadHome(testRoom.slug))?.products, [{ id: productId, slug: 'dresser', ...dresser }])
  assert.deepEqual(await furnishingsOf(testRoom), [{ id: furnishingId, slug: 'pantry', ...pantry }])
})

test("after deleting a Home, its Products and its Rooms' Furnishings are gone with it", async () => {
  const testRoom = await saveTestRoom()
  const productId = await saveProduct(testRoom.homeId, sideboard)
  const furnishingId = await saveFurnishing(testRoom.roomId, sideboards)
  const other = await saveTestRoom()

  await deleteHome(testRoom.homeId)

  await assert.rejects(saveProduct(other.homeId, { id: productId, ...sideboard }), /no Product/)
  await assert.rejects(saveFurnishing(other.roomId, { id: furnishingId, ...sideboards }), /no Furnishing/)
})

test('a Product whose Name its Home holds, or a Furnishing whose Name its Room holds, is rejected', async () => {
  const testRoom = await saveTestRoom()
  await saveProduct(testRoom.homeId, sideboard)
  await saveFurnishing(testRoom.roomId, sideboards)

  await assert.rejects(saveProduct(testRoom.homeId, { ...sideboard, name: 'SIDEBOARD' }), isTakenNameError)
  await assert.rejects(saveFurnishing(testRoom.roomId, { ...pantry, name: 'sideboards!' }), isTakenNameError)
})
