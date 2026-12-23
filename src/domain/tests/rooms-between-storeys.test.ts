import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, openEdge } from '../../../scripts/sample-data.ts'
import { sampleHome } from '../../../scripts/sample-home.ts'
import { sampleHomeWith } from '../../../scripts/sample-home-with.ts'
import { wholeHomeSchema } from '../index.ts'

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

/** The Kitchen's Ceiling raised to the height, level over its whole Footprint. */
const kitchenCeilingAt = (height: number): object => ({
  ceiling: [kitchen.footprint.map(([x, y]) => [x, y, height])]
})

/** The issue of the Kitchen, under the Attic's Bedroom. */
const kitchenIssue: Issue = { path: ['storeys', 1, 'rooms', 0, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }

test('a Room whose Ceiling lies more than the Tolerance above the Floor of a Room above it is rejected on its Ceiling', () => {
  assert.ok(isAccepted(sampleHomeWith([kitchen, kitchenCeilingAt(2804)])))
  rejectsWith(sampleHomeWith([kitchen, kitchenCeilingAt(2806)]), kitchenIssue)
})

/** The Bedroom with its east edge, at x 7400, moved to x, its Ceiling faces ending 3 mm inside it as before. */
const bedroomEndingAt = (x: number): object => ({
  footprint: atticBedroom.footprint.map(([cornerX, y]) => [cornerX === 7400 ? x : cornerX, y]),
  ceiling: atticBedroom.ceiling.map(face =>
    face.map(([cornerX, y, height]) => [cornerX === 7397 ? x - 3 : cornerX, y, height])
  )
})

test('a Room may reach into a Room above by a region at most as thick as the Tolerance', () => {
  assert.ok(isAccepted(sampleHomeWith([kitchen, kitchenCeilingAt(3000)], [atticBedroom, bedroomEndingAt(6004)])))
  rejectsWith(sampleHomeWith([kitchen, kitchenCeilingAt(3000)], [atticBedroom, bedroomEndingAt(6006)]), kitchenIssue)
})

/** A Ceiling face over the Kitchen between two x, with its height at each. */
const kitchenFace = (from: number, to: number, fromHeight: number, toHeight = fromHeight): number[][] => [
  [from, 0, fromHeight],
  [to, 0, toHeight],
  [to, 2800, toHeight],
  [from, 2800, fromHeight]
]

/** The sample Home with the Kitchen's Ceiling split into the faces and the Bedroom's east edge moved to x. */
const withKitchenCeiling = (faces: number[][][], bedroomEnd = 7400): unknown =>
  sampleHomeWith([kitchen, { ceiling: faces }], [atticBedroom, bedroomEndingAt(bedroomEnd)])

test('a gap between two Ceiling faces that together count over all of it does not reach into a Room above', () => {
  assert.ok(isAccepted(withKitchenCeiling([kitchenFace(6000, 6700, 2450), kitchenFace(6708, 9200, 2450)])))
})

test('in a gap between two Ceiling faces the higher one counts', () => {
  // The higher face begins at x 7400 and counts from x 7395 on.
  const faces = [kitchenFace(6000, 7394, 2450), kitchenFace(7400, 9200, 3000)]
  assert.ok(isAccepted(withKitchenCeiling(faces, 7399)))
  rejectsWith(withKitchenCeiling(faces, 7401), kitchenIssue)
})

test('where two Ceiling faces overlap within the Tolerance the higher one counts', () => {
  // The higher face, rising by 1 mm per mm, lies more than the Tolerance above the Bedroom's Floor from x 7398 on.
  const faces = [kitchenFace(6000, 7400, 2450), kitchenFace(7396, 9200, 2803, 4607)]
  assert.ok(isAccepted(withKitchenCeiling(faces, 7402)))
  rejectsWith(withKitchenCeiling(faces, 7404), kitchenIssue)
})

/** The sample Home with the Kitchen's Ceiling at the height and the Bedroom moved off the Attic to a Loft at 5600. */
const withBedroomInLoft = (kitchenHeight: number): unknown => {
  const home = sampleHomeWith([kitchen, kitchenCeilingAt(kitchenHeight)])
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  const atticRooms = attic.rooms.filter(room => room.name !== atticBedroom.name)
  assert.equal(atticRooms.length, attic.rooms.length - 1)
  return {
    ...home,
    storeys: [
      cellar,
      groundFloor,
      { ...attic, rooms: atticRooms },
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
  const home = sampleHomeWith([coveredBalcony, terrace])
  assert.ok(isAccepted(home))
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  rejectsWith(
    { ...home, storeys: [cellar, groundFloor, { ...attic, rooms: [...attic.rooms, upperBalcony] }] },
    { path: ['storeys', 1, 'rooms', 1, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }
  )
})

/** The sample Home with the upper balcony over the Balcony, whose Ceiling is a level face for each pair of y it lies between. */
const withBalconyCeiling = (...spans: [number, number][]): unknown => {
  const ceiling = spans.map(([from, to]) => [
    [2500, from, 2500],
    [5500, from, 2500],
    [5500, to, 2500],
    [2500, to, 2500]
  ])
  const home = sampleHomeWith([coveredBalcony, { ceiling }])
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  return { ...home, storeys: [cellar, groundFloor, { ...attic, rooms: [...attic.rooms, upperBalcony] }] }
}

/** The issue of the Balcony, under the upper balcony. */
const balconyIssue: Issue = { path: ['storeys', 1, 'rooms', 1, 'ceiling'], message: 'ceilingMustLieBelowRoomsAbove' }

test('a Ceiling may end twice the Tolerance short of an Open edge under a Room above and reaches into it beyond', () => {
  // The face ends 9 mm, then 11 mm, short of the Balcony's Open edge at y -1500.
  assert.ok(isAccepted(withBalconyCeiling([-1491, 0])))
  rejectsWith(withBalconyCeiling([-1489, 0]), balconyIssue)
})

test('a gap between two Ceiling faces may be three times the Tolerance wide under a Room above and reaches into it beyond', () => {
  // Each face counts 5 mm into the gap, 14 mm wide, then 16 mm, so 4 mm, then 6 mm, are left open.
  assert.ok(isAccepted(withBalconyCeiling([-1500, -814], [-800, 0])))
  rejectsWith(withBalconyCeiling([-1500, -816], [-800, 0]), balconyIssue)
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
  rejectsWith(sampleHomeWith([kitchen, { ...kitchenCeilingAt(3000), name: '' }]), {
    path: ['storeys', 1, 'rooms', 0, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
  rejectsWith(sampleHomeWith([kitchen, kitchenCeilingAt(3000)], [atticBedroom, { name: '' }]), {
    path: ['storeys', 2, 'rooms', 1, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
})

test('no Room is checked while a Storey lacks a usable elevation', () => {
  const home = sampleHomeWith([kitchen, kitchenCeilingAt(3000)])
  const [cellar, groundFloor, attic] = home.storeys
  assert.ok(cellar && groundFloor && attic)
  rejectsWith(
    { ...home, storeys: [{ ...cellar, elevation: 1.5 }, groundFloor, attic] },
    { path: ['storeys', 0, 'elevation'], message: 'Invalid input: expected int, received number' }
  )
})
