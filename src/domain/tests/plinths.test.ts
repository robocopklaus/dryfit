import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { livingRoom } from '../../../scripts/sample-data.ts'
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

/** The living room's tiled stove, with the given top in place of its own. */
const livingRoomWithPlinthUpTo = (upperEdge: number) => {
  const [chimney, stair, plinth] = livingRoom.fixtures
  return { ...livingRoom, fixtures: [chimney, stair, { ...plinth, upperEdge }] }
}

test('a Plinth without an upper edge is rejected', () => {
  const [chimney, stair, plinth] = livingRoom.fixtures

  rejectsWith(
    { ...livingRoom, fixtures: [chimney, stair, { ...plinth, upperEdge: undefined }] },
    { path: ['fixtures', 2, 'upperEdge'], message: 'Invalid input: expected number, received undefined' }
  )
})

test('a Plinth with its upper edge at the Floor is rejected', () => {
  rejectsWith(livingRoomWithPlinthUpTo(0), {
    path: ['fixtures', 2, 'upperEdge'],
    message: 'Too small: expected number to be >0'
  })
})

test('a Plinth 1 mm high passes', () => {
  const room = livingRoomWithPlinthUpTo(1)

  assert.deepEqual(roomSchema.parse(room), room)
})

const aboveCeilingPlinthIssue = (fixture: number) => ({
  path: ['fixtures', fixture],
  message: 'plinthsMustEndBelowCeiling'
})

test('a Plinth reaching more than 5 mm above a flat Ceiling is rejected', () => {
  rejectsWith(livingRoomWithPlinthUpTo(2506), aboveCeilingPlinthIssue(2))
})

test('a Plinth reaching less than 5 mm above a flat Ceiling passes', () => {
  const room = livingRoomWithPlinthUpTo(2504)

  assert.deepEqual(roomSchema.parse(room), room)
})

/**
 * The Study with a Plinth against its south knee wall, under the south slope, which rises 1 mm per mm northward from
 * 800 at the Wall, so above the Plinth's outline the Ceiling lies lowest, at 800, along the Wall.
 */
const studyWithPlinthUpTo = (upperEdge: number) => ({
  ...atticStudy,
  fixtures: [
    ...atticStudy.fixtures,
    {
      kind: 'plinth',
      outline: [
        [1000, 0],
        [1600, 0],
        [1600, 400],
        [1000, 400]
      ],
      upperEdge
    }
  ]
})

test('a Plinth reaching more than 5 mm above a sloped Ceiling is rejected', () => {
  rejectsWith(studyWithPlinthUpTo(806), aboveCeilingPlinthIssue(1))
})

test('a Plinth reaching less than 5 mm above a sloped Ceiling passes', () => {
  const room = studyWithPlinthUpTo(804)

  assert.deepEqual(roomSchema.parse(room), room)
})

test('a Ceiling that cannot be used leaves the Plinths unchecked against it', () => {
  const room = livingRoomWithPlinthUpTo(9000)
  const face = [
    [0, 0, 2500],
    [6000, 0, 2500]
  ]

  rejectsWith(
    { ...room, ceiling: [...room.ceiling, face] },
    { path: ['ceiling', 1], message: 'Too small: expected array to have >=3 items' }
  )
})
