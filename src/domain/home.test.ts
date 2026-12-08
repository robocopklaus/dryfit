import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, clockwiseFootprint, kitchen, livingRoom } from '../../scripts/sample-data.ts'
import { wholeHomeSchema } from './index.ts'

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

test('a Room whose Name another Room of its Storey holds is rejected', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [{ name: 'Ground floor', elevation: 0, rooms: [kitchen, livingRoom, { ...kitchen, name: 'KITCHEN!' }] }]
    },
    { path: ['storeys', 0, 'rooms', 2, 'name'], message: 'nameMustBeUnique' }
  )
})

test('Rooms of different Storeys may share a Name', () => {
  const home = {
    name: 'Villa',
    storeys: [
      { name: 'Ground floor', elevation: 0, rooms: [kitchen] },
      { name: 'Attic', elevation: 2800, rooms: [atticStudy, kitchen] }
    ]
  }

  assert.deepEqual(wholeHomeSchema.parse(home), home)
})

test('a Storey whose Name another Storey of its Home holds is rejected', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [
        { name: 'Ground floor', elevation: 0, rooms: [] },
        { name: 'ground-floor', elevation: 2800, rooms: [] }
      ]
    },
    { path: ['storeys', 1, 'name'], message: 'nameMustBeUnique' }
  )
})

test('a whole Home reports every issue of its Rooms with its path, along with every Name its Rooms share', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [{ name: 'Ground floor', elevation: 0, rooms: [{ ...kitchen, footprint: clockwiseFootprint }, kitchen] }]
    },
    { path: ['storeys', 0, 'rooms', 0, 'footprint'], message: 'footprintMustBeCounterclockwise' },
    { path: ['storeys', 0, 'rooms', 1, 'name'], message: 'nameMustBeUnique' }
  )
})
