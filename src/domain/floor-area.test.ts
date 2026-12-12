import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, kitchen, kitchenDiner, livingRoom } from '../../scripts/sample-data.ts'
import { generateRooms } from '../../scripts/generate-rooms.ts'
import { type Fixture, floorAreaOf, type Room, roomSchema } from './index.ts'

/** The area a polygon encloses, by the shoelace formula, positive when it runs counterclockwise. */
const areaOf = (polygon: Room['footprint']): number =>
  polygon.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = polygon[(i + 1) % polygon.length] ?? [x, y]
    return sum + (x * nextY - nextX * y) / 2
  }, 0)

test("a Room without a chimney, a column or a Plinth has its Footprint's area as its Floor area", () => {
  // 3200 × 3200 mm
  assert.equal(floorAreaOf(kitchenDiner), 10_240_000)
})

test('a column is deducted from the Floor area', () => {
  // 4200 × 3600 mm less the 120 × 160 mm column
  assert.equal(floorAreaOf(atticStudy), 15_100_800)
})

test('a chimney and a column that overlap are deducted once', () => {
  const [chimney] = livingRoom.fixtures
  // Listed clockwise, which a Fixture may be, over the chimney's north-east corner.
  const column: Fixture = {
    kind: 'column',
    outline: [
      [2400, 2300],
      [2400, 2500],
      [2600, 2500],
      [2600, 2300]
    ]
  }
  // The L-shaped 25 m² less the 500 × 400 mm chimney and the 200 × 200 mm column, but their 100 × 100 mm overlap once
  assert.equal(floorAreaOf({ ...livingRoom, fixtures: [chimney, column] }), 24_770_000)
})

test('a Plinth is deducted from the Floor area', () => {
  // The L-shaped 25 m² less the 500 × 400 mm chimney and the 700 × 500 mm tiled stove touching it, not the Stair
  assert.equal(floorAreaOf(livingRoom), 24_450_000)
})

test('a Plinth that overlaps a chimney is deducted once', () => {
  const [chimney, stair, stove] = livingRoom.fixtures
  // The tiled stove reaching 100 mm further south, over the chimney's northern strip.
  const outline: Fixture['outline'] = [
    [1900, 2300],
    [2600, 2300],
    [2600, 2900],
    [1900, 2900]
  ]
  // The L-shaped 25 m² less the 500 × 400 mm chimney and the 700 × 600 mm stove, but their 500 × 100 mm overlap once
  assert.equal(floorAreaOf({ ...livingRoom, fixtures: [chimney, stair, { ...stove, outline }] }), 24_430_000)
})

test('a Stair and a Beam are not deducted from the Floor area', () => {
  const [chimney, stair] = livingRoom.fixtures
  // The L-shaped 25 m² less only the 500 × 400 mm chimney, not the Stair
  assert.equal(floorAreaOf({ ...livingRoom, fixtures: [chimney, stair] }), 24_800_000)
  // 3200 × 2800 mm, the Beam spanning it included
  assert.equal(floorAreaOf(kitchen), 8_960_000)
})

test("a Room's Floor area lies between its Footprint's area and that less its chimneys', columns' and Plinths', and equals the Footprint's without any", () => {
  const rooms = generateRooms(2000, 1).flatMap(room => roomSchema.safeParse(room).data ?? [])
  // About 880 are accepted, some 390 of them with a chimney, a column or a Plinth.
  assert.ok(rooms.length > 500)
  for (const room of rooms) {
    const footprintArea = areaOf(room.footprint)
    const blocking = room.fixtures.filter(({ kind }) => kind === 'chimney' || kind === 'column' || kind === 'plinth')
    const floorArea = floorAreaOf(room)
    if (blocking.length === 0) assert.equal(floorArea, footprintArea)
    assert.ok(floorArea <= footprintArea)
    assert.ok(floorArea >= footprintArea - blocking.reduce((sum, { outline }) => sum + Math.abs(areaOf(outline)), 0))
  }
})

test('only the part of a column inside the Footprint is deducted', () => {
  // The Study's column moved east to reach 4 mm beyond its gable Wall, as the Tolerance allows.
  const column: Fixture = {
    kind: 'column',
    outline: [
      [4084, 1700],
      [4204, 1700],
      [4204, 1860],
      [4084, 1860]
    ]
  }
  const room = { ...atticStudy, fixtures: [column] }
  assert.ok(roomSchema.safeParse(room).success)
  // 4200 × 3600 mm less the 116 × 160 mm of the column inside it
  assert.equal(floorAreaOf(room), 15_101_440)
})
