import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, openEdge } from '../../scripts/sample-data.ts'
import { sampleHome } from '../../scripts/sample-home.ts'
import { type Room, type WholeHome, wholeHomeSchema } from './index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the whole Home is rejected with exactly these issues. */
const rejectsWith = (home: unknown, ...issues: Issue[]): void => {
  const { error } = wholeHomeSchema.safeParse(home)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

const isAccepted = (home: unknown): boolean => wholeHomeSchema.safeParse(home).success

/** The sample Home with each listed Room's fields changed as given, the rest kept. */
const withRooms = (...changes: [Room, object][]): WholeHome => ({
  ...sampleHome,
  storeys: sampleHome.storeys.map(storey => ({
    ...storey,
    rooms: storey.rooms.map(room => ({ ...room, ...changes.find(([changed]) => changed.name === room.name)?.[1] }))
  }))
})

/** The Kitchen's Ceiling raised to the height, level over its whole Footprint. */
const kitchenCeilingAt = (height: number): object => ({
  ceiling: [kitchen.footprint.map(([x, y]) => [x, y, height])]
})

/** The issue of the Kitchen, under the Attic's Bedroom. */
const kitchenIssue: Issue = { path: ['storeys', 1, 'rooms', 0, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }

test('a Room whose Ceiling lies more than the Tolerance above the Floor of a Room above it is rejected on its Ceiling', () => {
  assert.ok(isAccepted(withRooms([kitchen, kitchenCeilingAt(2804)])))
  rejectsWith(withRooms([kitchen, kitchenCeilingAt(2806)]), kitchenIssue)
})

/** The Bedroom with its east edge, at x 7400, moved to x, its Ceiling faces ending 3 mm inside it as before. */
const bedroomEndingAt = (x: number): object => ({
  footprint: atticBedroom.footprint.map(([cornerX, y]) => [cornerX === 7400 ? x : cornerX, y]),
  ceiling: atticBedroom.ceiling.map(face =>
    face.map(([cornerX, y, height]) => [cornerX === 7397 ? x - 3 : cornerX, y, height])
  )
})

test('a Room may reach into a Room above by a region at most as thick as the Tolerance', () => {
  assert.ok(isAccepted(withRooms([kitchen, kitchenCeilingAt(3000)], [atticBedroom, bedroomEndingAt(6004)])))
  rejectsWith(withRooms([kitchen, kitchenCeilingAt(3000)], [atticBedroom, bedroomEndingAt(6006)]), kitchenIssue)
})

/** The sample Home with the Kitchen's Ceiling at the height and the Bedroom moved off the Attic to a Loft at 5600. */
const withBedroomInLoft = (kitchenHeight: number): unknown => {
  const [cellar, groundFloor, attic] = sampleHome.storeys
  assert.ok(cellar && groundFloor && attic)
  return {
    ...sampleHome,
    storeys: [
      cellar,
      {
        ...groundFloor,
        rooms: groundFloor.rooms.map(room =>
          room.name === kitchen.name ? { ...room, ...kitchenCeilingAt(kitchenHeight) } : room
        )
      },
      { ...attic, rooms: attic.rooms.filter(room => room !== atticBedroom) },
      { name: 'Loft', elevation: 5600, rooms: [atticBedroom] }
    ]
  }
}

test('a double-height Room may reach above a Storey where no Room of it lies over it, but not into a Room higher up', () => {
  assert.ok(isAccepted(withBedroomInLoft(5500)))
  rejectsWith(withBedroomInLoft(6000), kitchenIssue)
})

/** A terrace in place of the Balcony: its Footprint with only Open edges and no Ceiling faces. */
const terrace = {
  ...coveredBalcony,
  name: 'Terrace',
  edges: coveredBalcony.edges.map(() => openEdge),
  ceiling: [],
  openings: [],
  fixtures: []
}

/** A Room of the Attic over the Balcony, with its Footprint, edges and Ceiling. */
const upperBalcony = {
  name: 'Upper balcony',
  footprint: coveredBalcony.footprint,
  edges: coveredBalcony.edges,
  ceiling: coveredBalcony.ceiling,
  openings: [],
  fixtures: []
}

test('a part of a Footprint open to the sky reaches into any Room above it', () => {
  const home = withRooms([coveredBalcony, terrace])
  assert.ok(isAccepted(home))
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  rejectsWith(
    { ...home, storeys: [cellar, groundFloor, { ...attic, rooms: [...attic.rooms, upperBalcony] }] },
    { path: ['storeys', 1, 'rooms', 1, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }
  )
})

test('of two Storeys at the same elevation, a Room of the later one reaches into a Room of the earlier one over it', () => {
  const studio = {
    name: 'Studio',
    footprint: atticStudy.footprint,
    edges: atticStudy.edges,
    ceiling: atticStudy.ceiling,
    openings: [],
    fixtures: []
  }
  rejectsWith(
    { ...sampleHome, storeys: [...sampleHome.storeys, { name: 'Annex', elevation: 2800, rooms: [studio] }] },
    { path: ['storeys', 3, 'rooms', 0, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }
  )
})

test('a Room is left unchecked against a Room with issues of its own', () => {
  rejectsWith(withRooms([kitchen, { ...kitchenCeilingAt(3000), name: '' }]), {
    path: ['storeys', 1, 'rooms', 0, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
  rejectsWith(withRooms([kitchen, kitchenCeilingAt(3000)], [atticBedroom, { name: '' }]), {
    path: ['storeys', 2, 'rooms', 1, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
})

test('no Room is checked while a Storey lacks a usable elevation', () => {
  const home = withRooms([kitchen, kitchenCeilingAt(3000)])
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  rejectsWith(
    { ...home, storeys: [{ ...cellar, elevation: 1.5 }, groundFloor, attic] },
    { path: ['storeys', 0, 'elevation'], message: 'Invalid input: expected int, received number' }
  )
})
