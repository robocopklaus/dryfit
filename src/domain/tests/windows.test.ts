import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticBedroom } from '../../../scripts/sample-attic.ts'
import { roomSchema } from '../index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues, each custom one reporting a message key (CODING_STANDARDS.md). */
const rejectsWith = (room: unknown, ...issues: Issue[]): void => {
  const { error } = roomSchema.safeParse(room)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
  for (const { code, message } of error.issues) if (code === 'custom') assert.match(message, /^[a-z][a-zA-Z0-9]*$/)
}

// Its gable Wall's Ceiling rises from 1003 at y = 3 to 2799 at y = 1799, 1 mm for each mm along the Wall.
const [gableWindow] = atticBedroom.openings

test('a Window whose top slopes with the Ceiling passes', () => {
  assert.deepEqual(roomSchema.parse(atticBedroom), atticBedroom)
})

test('a Window whose sloped top reaches 6 mm above the Ceiling at its far side is rejected', () => {
  // The Ceiling lies at 2400 above the far side, 1600 above the sill.
  rejectsWith(
    { ...atticBedroom, openings: [{ ...gableWindow, farHeight: 1606 }] },
    { path: ['openings', 0], message: 'openingsMustStayBelowCeiling' }
  )
})

test('a Window whose sloped top reaches 4 mm above the Ceiling at its far side passes', () => {
  const room = { ...atticBedroom, openings: [{ ...gableWindow, farHeight: 1604 }] }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a triangular Window, whose top slopes down to its sill at one side, passes', () => {
  const room = { ...atticBedroom, openings: [{ ...gableWindow, height: 0 }] }

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Window whose heights are both 0 is rejected as empty', () => {
  rejectsWith(
    {
      ...atticBedroom,
      openings: [
        { kind: 'window', edge: 1, offset: 400, width: 1000, sill: 800, height: 0, swing: 'in' },
        { ...gableWindow, height: 0, farHeight: 0 }
      ]
    },
    { path: ['openings', 0], message: 'windowsMustNotBeEmpty' },
    { path: ['openings', 1], message: 'windowsMustNotBeEmpty' }
  )
})

test('a Window with a negative far height is rejected', () => {
  rejectsWith(
    { ...atticBedroom, openings: [{ ...gableWindow, farHeight: -1 }] },
    { path: ['openings', 0, 'farHeight'], message: 'Too small: expected number to be >=0' }
  )
})

test('an empty Window is rejected even when its Wall cannot be read', () => {
  const footprint = [
    [4200, 0],
    [5000, 0],
    [6000, 0],
    [7400, 0]
  ]

  rejectsWith(
    { ...atticBedroom, footprint, openings: [{ ...gableWindow, height: 0, farHeight: 0 }] },
    { path: ['footprint'], message: 'footprintMustEncloseArea' },
    { path: ['openings', 0], message: 'windowsMustNotBeEmpty' }
  )
})
