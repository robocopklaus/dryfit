import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { storageRoom } from '../../../scripts/sample-cellar.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import {
  bench,
  pantry,
  readingCorner,
  sampleProducts,
  sideboards,
  sideTables,
  stoveShelf
} from '../../../scripts/sample-furnishings.ts'
import {
  boxesOf,
  boxesOfFirstFurnishings,
  conflictsOf,
  type Furnishing,
  hasFurnishing,
  type Room,
  type SavedRoom,
  type Storey
} from '../index.ts'

/** The Room saved with the Furnishings in the order given, as loading gives them: by Name. */
const saved = (room: Room, ...furnishings: Furnishing[]): SavedRoom => ({
  ...room,
  id: room.name,
  slug: room.name,
  furnishings: furnishings.map(furnishing => ({ ...furnishing, id: furnishing.name, slug: furnishing.name }))
})

/** The Storey with the Rooms in the order given, as loading gives them: by Name. */
const storeyOf = (name: string, elevation: number, ...rooms: SavedRoom[]): Storey => ({
  id: name,
  slug: name,
  name,
  elevation,
  rooms
})

test('a Storey gives the boxes of each Room’s first Furnishing, up from its Floor, with what each runs into', () => {
  const attic = storeyOf('Attic', 2800, saved(atticBedroom, sideTables), saved(atticStudy, readingCorner, sideboards))

  const { boxes, conflicts } = boxesOfFirstFurnishings(attic, sampleProducts)

  const sideTableBoxes = boxesOf(atticBedroom, sideTables, sampleProducts)
  const readingCornerBoxes = boxesOf(atticStudy, readingCorner, sampleProducts)
  assert.equal(sideTableBoxes.length, 2)
  assert.equal(readingCornerBoxes.length, 3)
  assert.deepEqual(boxes, [...sideTableBoxes, ...readingCornerBoxes])
  assert.deepEqual(conflicts, [[], [], ...conflictsOf(atticStudy, readingCorner, sampleProducts)])
  // Each Piece of Reading corner runs into something: the hanging Sideboard reaches above the Ceiling, the Armchair
  // runs into the column and the Side table into the Armchair.
  assert.ok(conflicts.slice(2).every(pieceConflicts => pieceConflicts.length > 0))
})

test('a Room without a Furnishing gives no boxes', () => {
  const groundFloor = storeyOf(
    'Ground floor',
    0,
    saved(coveredBalcony, bench),
    saved(kitchen, pantry),
    saved(kitchenDiner),
    saved(livingRoom, stoveShelf)
  )

  const { boxes, conflicts } = boxesOfFirstFurnishings(groundFloor, sampleProducts)

  assert.deepEqual(boxes, [
    ...boxesOf(coveredBalcony, bench, sampleProducts),
    ...boxesOf(kitchen, pantry, sampleProducts),
    ...boxesOf(livingRoom, stoveShelf, sampleProducts)
  ])
  assert.deepEqual(conflicts, [
    ...conflictsOf(coveredBalcony, bench, sampleProducts),
    ...conflictsOf(kitchen, pantry, sampleProducts),
    ...conflictsOf(livingRoom, stoveShelf, sampleProducts)
  ])
})

test('Rooms have a Furnishing when one of them has one, and none when none of them has', () => {
  assert.equal(hasFurnishing([kitchenDiner, { ...kitchen, furnishings: [pantry] }]), true)
  assert.equal(hasFurnishing([storageRoom, { ...kitchen, furnishings: [] }]), false)
})
