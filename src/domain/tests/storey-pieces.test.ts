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
  smallTable,
  stoveShelf
} from '../../../scripts/sample-furnishings.ts'
import {
  boxesInHome,
  boxesOf,
  boxesOfChosenFurnishings,
  type Furnishing,
  hasChosenFurnishing,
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

const bedroom = saved(atticBedroom, sideTables)

/** The Attic with the Bedroom, which has no Chosen Furnishing, and the Study with the one named. */
const atticWithStudyChoosing = (chosenFurnishing: string): Storey =>
  storeyOf('Attic', 2800, bedroom, saved({ ...atticStudy, chosenFurnishing }, readingCorner, sideboards))

test('a Storey gives the boxes of each Room’s Chosen Furnishing, though another sorts first, and none for a Room without one', () => {
  const boxes = boxesOfChosenFurnishings(atticWithStudyChoosing('Sideboards'), sampleProducts)

  assert.equal(boxes.length, 1)
  assert.deepEqual(boxes, boxesOf(atticStudy, sideboards, sampleProducts))
})

test('a Storey gives the boxes of several Rooms, a Chosen Furnishing named in another case, with what each runs into', () => {
  const groundFloor = storeyOf(
    'Ground floor',
    0,
    saved({ ...coveredBalcony, chosenFurnishing: 'Bench' }, bench),
    saved({ ...kitchen, chosenFurnishing: 'SMALL TABLE' }, pantry, smallTable),
    saved(kitchenDiner),
    saved(livingRoom, stoveShelf)
  )

  const boxes = boxesOfChosenFurnishings(groundFloor, sampleProducts)

  assert.deepEqual(boxes, [
    ...boxesOf(coveredBalcony, bench, sampleProducts),
    ...boxesOf(kitchen, smallTable, sampleProducts)
  ])
  // The Dining table's Clearances behind and beside it reach into the Walls; the Bench and the Chair fit.
  assert.deepEqual(
    boxes.map(({ product, conflicts }) => [product.name, conflicts.length > 0]),
    [
      ['Bench', false],
      ['Dining table', true],
      ['Chair', false]
    ]
  )
})

test('a Storey gives the same boxes in the Home’s frame, each raised by its elevation, with the same conflicts', () => {
  const [sideboard, ...others] = boxesInHome(atticWithStudyChoosing('Sideboards'), sampleProducts)

  assert.deepEqual(others, [])
  // The Study's Sideboard stands on the Floor, 2800 up in the Home's frame, and is 740 mm high.
  assert.deepEqual([sideboard?.product.name, sideboard?.bottom, sideboard?.top], ['Sideboard', 2800, 3540])
  assert.deepEqual(sideboard?.conflicts, [])

  const attic = atticWithStudyChoosing('Reading corner')

  assert.deepEqual(
    boxesInHome(attic, sampleProducts),
    boxesOfChosenFurnishings(attic, sampleProducts).map(box => ({
      ...box,
      bottom: box.bottom + 2800,
      top: box.top + 2800
    }))
  )
  // In Reading corner it hangs 200 mm above the Floor, reaching above the Ceiling.
  assert.deepEqual(boxesInHome(attic, sampleProducts)[0]?.conflicts, [{ message: 'pieceReachesAboveCeiling' }])
})

test('Rooms have a Chosen Furnishing when one of them has one, and none when none has, whatever their Furnishings', () => {
  const openKitchen = { ...kitchen, furnishings: [pantry] }

  assert.equal(hasChosenFurnishing([kitchenDiner, openKitchen, { ...openKitchen, chosenFurnishing: 'Pantry' }]), true)
  assert.equal(hasChosenFurnishing([storageRoom, openKitchen]), false)
})
