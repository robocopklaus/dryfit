import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, lightOak } from '../../../scripts/sample-attic.ts'
import { generateRooms, hasValidShape } from '../../../scripts/generate-rooms.ts'
import { type SavedRoom, type Storey, type Surface, storeySchema, surfacesInHome, surfacesOf } from '../index.ts'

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

test('a Storey whose elevation a 32-bit integer cannot hold is rejected', () => {
  rejectsWith(
    { name: 'Attic', elevation: 2 ** 31 },
    { path: ['elevation'], message: 'Too big: expected number to be <=2147483647' }
  )
})

test("a Storey's Rooms show in their Home's frame with every corner and hole exactly its elevation above where the Room alone shows it", () => {
  const rooms = generateRooms(2000, 1)
    .filter(hasValidShape)
    .map((room, i): SavedRoom => ({ ...room, id: String(i), slug: String(i), furnishings: [] }))
  for (const elevation of [-2750, 0, 2800]) {
    const storey: Storey = { id: 'storey', slug: 'storey', name: 'Attic', elevation, rooms }
    const raise = (points: Surface['corners']): Surface['corners'] =>
      points.map(([x, y, height]) => [x, y, height + elevation])
    assert.deepEqual(
      surfacesInHome(storey),
      rooms
        .flatMap(surfacesOf)
        .map(surface => ({ ...surface, corners: raise(surface.corners), holes: surface.holes.map(raise) }))
    )
  }
})

test("a Room's Floor keeps its Finish's colour in the Home's frame", () => {
  const study: SavedRoom = { id: '', slug: 'study', ...atticStudy, floorFinish: lightOak, furnishings: [] }
  const [floor] = surfacesInHome({ id: '', slug: 'attic', name: 'Attic', elevation: 2800, rooms: [study] })
  assert.equal(floor?.term, 'floor')
  assert.equal(floor.colour, lightOak.colour)
})
