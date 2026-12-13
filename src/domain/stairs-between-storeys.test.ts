import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../scripts/sample-attic.ts'
import { storageRoom } from '../../scripts/sample-cellar.ts'
import { livingRoom } from '../../scripts/sample-data.ts'
import { sampleHome } from '../../scripts/sample-home.ts'
import { type Room, wholeHomeSchema } from './index.ts'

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
const withRooms = (...changes: [Room, object][]): unknown => ({
  ...sampleHome,
  storeys: sampleHome.storeys.map(storey => ({
    ...storey,
    rooms: storey.rooms.map(room => ({ ...room, ...changes.find(([changed]) => changed === room)?.[1] }))
  }))
})

/** The issue of the Living room's Stair to the cellar. */
const livingRoomStairIssue: Issue = {
  path: ['storeys', 1, 'rooms', 2, 'fixtures', 1],
  message: 'stairsMustAppearOnBothStoreys'
}

test('a Stair without a counterpart on a neighbouring Storey is rejected on it', () => {
  assert.ok(isAccepted(sampleHome))
  rejectsWith(withRooms([storageRoom, { fixtures: [] }]), livingRoomStairIssue)
})

const [storageStair] = storageRoom.fixtures
assert.ok(storageStair)

/** The issue of the Storage room's Stair to the ground floor. */
const storageStairIssue: Issue = {
  path: ['storeys', 0, 'rooms', 0, 'fixtures', 0],
  message: 'stairsMustAppearOnBothStoreys'
}

/** The sample Home with the Storage room's Stair given this outline. */
const withStorageStair = (outline: number[][]): unknown =>
  withRooms([storageRoom, { fixtures: [{ ...storageStair, outline }] }])

test("a Stair's counterpart coincides with it within the Tolerance, corner for corner", () => {
  const [first, ...rest] = storageStair.outline
  assert.ok(first)
  const [x, y] = first
  assert.ok(isAccepted(withStorageStair([[x + 4, y], ...rest])))
  rejectsWith(withStorageStair([[x + 6, y], ...rest]), storageStairIssue, livingRoomStairIssue)
})

test("a Stair's counterpart may start at another corner and run the other way", () => {
  const [first, ...rest] = storageStair.outline
  assert.ok(first)
  assert.ok(isAccepted(withStorageStair([...rest, first])))
  assert.ok(isAccepted(withStorageStair(storageStair.outline.toReversed())))
})

/** The sample Home with these Storeys added after its own. */
const withStoreys = (...storeys: object[]): unknown => ({ ...sampleHome, storeys: [...sampleHome.storeys, ...storeys] })

test('a Stair needs its counterpart on a Storey at the nearest elevation above or below, any of them', () => {
  rejectsWith(withStoreys({ name: 'Mezzanine', elevation: -1200, rooms: [] }), storageStairIssue, livingRoomStairIssue)
  assert.ok(isAccepted(withStoreys({ name: 'Boiler level', elevation: -2400, rooms: [] })))
  const [cellar, ...rest] = sampleHome.storeys
  assert.ok(cellar)
  assert.ok(
    isAccepted({
      ...sampleHome,
      storeys: [
        { ...cellar, rooms: [{ ...storageRoom, fixtures: [] }] },
        ...rest,
        { name: 'Boiler level', elevation: -2400, rooms: [storageRoom] }
      ]
    })
  )
})

test('one Stair may serve as the counterpart of a Stair below and one above it', () => {
  const landing: Room = {
    name: 'Landing',
    footprint: [
      [0, 3600],
      [3500, 3600],
      [3500, 5000],
      [0, 5000]
    ],
    edges: storageRoom.edges.slice(0, 4),
    ceiling: [
      [
        [0, 3600, 2000],
        [3500, 3600, 2000],
        [3500, 5000, 2000],
        [0, 5000, 2000]
      ]
    ],
    openings: [],
    fixtures: [storageStair]
  }
  const [cellar, groundFloor, attic] = sampleHome.storeys
  assert.ok(cellar && groundFloor && attic)
  assert.ok(
    isAccepted({ ...sampleHome, storeys: [cellar, groundFloor, { ...attic, rooms: [...attic.rooms, landing] }] })
  )
})

test('a Stair is left unchecked while its own Room or one on a neighbouring Storey has issues of its own', () => {
  const withoutStorageStair: [Room, object] = [storageRoom, { fixtures: [] }]
  rejectsWith(withRooms(withoutStorageStair, [livingRoom, { name: '' }]), {
    path: ['storeys', 1, 'rooms', 2, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
  rejectsWith(withRooms(withoutStorageStair, [atticStudy, { name: '' }]), {
    path: ['storeys', 2, 'rooms', 0, 'name'],
    message: 'nameMustContainLetterOrDigit'
  })
})

test('no Stair is checked while a Storey lacks a usable elevation', () => {
  const [cellar, groundFloor, attic] = sampleHome.storeys
  assert.ok(cellar && groundFloor && attic)
  rejectsWith(
    {
      ...sampleHome,
      storeys: [{ ...cellar, rooms: [{ ...storageRoom, fixtures: [] }] }, groundFloor, { ...attic, elevation: 1.5 }]
    },
    { path: ['storeys', 2, 'elevation'], message: 'Invalid input: expected int, received number' }
  )
})
