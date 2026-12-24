import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import { kitchen } from '../../scripts/sample-data.ts'
import { pantry, readingCorner, sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import type { SavedFurnishing } from '../domain/index.ts'
import {
  db,
  deleteHome,
  loadHome,
  loadModel,
  saveFurnishing,
  saveHome,
  saveProduct,
  saveRoom,
  saveStorey
} from './db.server.ts'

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

const [sampleSideboard, armchair] = sampleProducts
assert.ok(sampleSideboard && armchair)
/** The sample Sideboard without its model's path, which only the file the Home comes from gives meaning. */
const { model: _path, ...sideboard } = sampleSideboard

/** The bytes of a model, which the database keeps as they are, whatever they hold, and loads as a Buffer. */
const model = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0, 1, 2, 255])

/** The Sideboard as a Dresser, narrower and without a colour. */
const dresser = { name: 'Dresser', width: 1000, depth: 420, height: 740 }

test('a Home loads with its Products ordered by Name, each with its slug, and a Brand and a colour only where it has one', async () => {
  const testRoom = await saveTestRoom()
  const sideboardId = await saveProduct(testRoom.homeId, sideboard)
  const armchairId = await saveProduct(testRoom.homeId, armchair)

  assert.deepEqual((await loadHome(testRoom.slug))?.products, [
    { id: armchairId, slug: 'armchair', ...armchair, hasModel: false },
    { id: sideboardId, slug: 'sideboard', ...sideboard, hasModel: false }
  ])
})

test('a Product saved with a model loads saying it has one, and its model loads by its Home’s and its slugs', async () => {
  const testRoom = await saveTestRoom()
  const sideboardId = await saveProduct(testRoom.homeId, { ...sideboard, model: 'sideboard.glb' }, model)
  await saveProduct(testRoom.homeId, armchair)

  assert.deepEqual((await loadHome(testRoom.slug))?.products[1], {
    id: sideboardId,
    slug: 'sideboard',
    ...sideboard,
    hasModel: true
  })
  assert.deepEqual(await loadModel(testRoom.slug, 'sideboard'), model)
  assert.equal(await loadModel(testRoom.slug, 'armchair'), undefined)
  assert.equal(await loadModel(testRoom.slug, 'dresser'), undefined)
})

test('a Product saved again without a model loses the one it had', async () => {
  const testRoom = await saveTestRoom()
  const id = await saveProduct(testRoom.homeId, sideboard, model)

  await saveProduct(testRoom.homeId, { id, ...sideboard })

  assert.equal((await loadHome(testRoom.slug))?.products[0]?.hasModel, false)
  assert.equal(await loadModel(testRoom.slug, 'sideboard'), undefined)
})

test('a Product cut to the Ceiling loads saying so, and saved again without it loads without', async () => {
  const testRoom = await saveTestRoom()
  const id = await saveProduct(testRoom.homeId, { ...armchair, isCutToCeiling: true })
  assert.deepEqual((await loadHome(testRoom.slug))?.products, [
    { id, slug: 'armchair', ...armchair, isCutToCeiling: true, hasModel: false }
  ])

  await saveProduct(testRoom.homeId, { id, ...armchair })

  assert.deepEqual((await loadHome(testRoom.slug))?.products, [{ id, slug: 'armchair', ...armchair, hasModel: false }])
})

test('a Product with a Clearance that may stand in others’ loads with both, and saved again without them loads without', async () => {
  const testRoom = await saveTestRoom()
  const clearance = { front: 600, back: 300, sides: 200, eitherSide: 700 }
  const id = await saveProduct(testRoom.homeId, { ...armchair, clearance, canStandInClearance: true })
  assert.deepEqual((await loadHome(testRoom.slug))?.products, [
    { id, slug: 'armchair', ...armchair, clearance, canStandInClearance: true, hasModel: false }
  ])

  await saveProduct(testRoom.homeId, { id, ...armchair })

  assert.deepEqual((await loadHome(testRoom.slug))?.products, [{ id, slug: 'armchair', ...armchair, hasModel: false }])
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
  assert.deepEqual((await loadHome(testRoom.slug))?.products, [
    { id: productId, slug: 'dresser', ...dresser, hasModel: false }
  ])
  assert.deepEqual(await furnishingsOf(testRoom), [{ id: furnishingId, slug: 'pantry', ...pantry }])
})

test('saving a Product with its id under another Home is rejected and leaves it where and as it was', async () => {
  const testRoom = await saveTestRoom()
  const otherHome = await saveTestRoom()
  const id = await saveProduct(testRoom.homeId, sideboard, model)

  await assert.rejects(saveProduct(otherHome.homeId, { id, ...dresser }), /no Product/)
  assert.deepEqual((await loadHome(testRoom.slug))?.products, [{ id, slug: 'sideboard', ...sideboard, hasModel: true }])
  assert.deepEqual(await loadModel(testRoom.slug, 'sideboard'), model)
  assert.deepEqual((await loadHome(otherHome.slug))?.products, [])
})

test('saving a Furnishing with its id under another Room is rejected and leaves it where and as it was', async () => {
  const testRoom = await saveTestRoom()
  const otherRoom = await saveTestRoom()
  const id = await saveFurnishing(testRoom.roomId, sideboards)

  await assert.rejects(saveFurnishing(otherRoom.roomId, { id, ...pantry }), /no Furnishing/)
  assert.deepEqual(await furnishingsOf(testRoom), [{ id, slug: 'sideboards', ...sideboards }])
  assert.deepEqual(await furnishingsOf(otherRoom), [])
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
