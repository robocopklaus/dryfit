import assert from 'node:assert/strict'
import { test } from 'node:test'
import { livingRoom } from '../../scripts/sample-data.ts'
import { leavesFromAbove, roomSchema } from './index.ts'

// The Living room's Door to the Balcony runs from 3600 to 4500 along the Living room's south Wall, at y = 0, with the
// Living room to the north of it. Seen from inside, facing the Door, the left hand points east.
const [livingRoomDoor] = livingRoom.openings

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues. */
const rejectsWith = (room: unknown, ...issues: Issue[]): void => {
  const { error } = roomSchema.safeParse(room)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

/** The Living room's Door with its Leaf hinged on this side and swinging this way. */
const withLeaf = (hinge: 'left' | 'right', swing: 'in' | 'out') => ({
  ...livingRoomDoor,
  leaf: { kind: 'hinged' as const, hinge, swing }
})

test("a hinged Door's Leaf stands open at 90° on its hinge side, into the Room or out of it", () => {
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaf('left', 'in')), [
    {
      hinge: [4500, 0],
      open: [4500, 900],
      closed: [3600, 0]
    }
  ])
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaf('left', 'out')), [
    {
      hinge: [4500, 0],
      open: [4500, -900],
      closed: [3600, 0]
    }
  ])
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaf('right', 'in')), [
    {
      hinge: [3600, 0],
      open: [3600, 900],
      closed: [4500, 0]
    }
  ])
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaf('right', 'out')), [
    {
      hinge: [3600, 0],
      open: [3600, -900],
      closed: [4500, 0]
    }
  ])
})

/** The Living room's Door with two Leaves meeting this far from its near side, at x = 3600. */
const withLeaves = (split: number, swing: 'in' | 'out' = 'in') => ({
  ...livingRoomDoor,
  leaf: { kind: 'double' as const, swing, split }
})

test('a Door with two Leaves passes, its Leaves of equal or different widths', () => {
  for (const door of [withLeaves(450), withLeaves(300, 'out')]) {
    const room = { ...livingRoom, openings: [door] }

    assert.deepEqual(roomSchema.parse(room), room)
  }
})

/** The Living room with only this Opening. */
const withDoor = (door: object) => ({ ...livingRoom, openings: [door] })

test("a Door's two Leaves are never empty: they meet inside the Door", () => {
  assert.ok(roomSchema.safeParse(withDoor(withLeaves(1))).success)
  assert.ok(roomSchema.safeParse(withDoor(withLeaves(899))).success)
  rejectsWith(withDoor(withLeaves(0)), {
    path: ['openings', 0, 'leaf', 'split'],
    message: 'Too small: expected number to be >0'
  })
  rejectsWith(withDoor(withLeaves(900)), { path: ['openings', 0], message: 'doorLeavesMustMeetInsideDoor' })
})

test("a Door's two Leaves stand open at 90° from its two sides, each as long as it is wide", () => {
  // The near Leaf, 300 mm wide, turns on the Door's side at x = 3600; the far one, 600 mm wide, on its side at 4500.
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaves(300)), [
    { hinge: [3600, 0], open: [3600, 300], closed: [3900, 0] },
    { hinge: [4500, 0], open: [4500, 600], closed: [3900, 0] }
  ])
  assert.deepEqual(leavesFromAbove(livingRoom, withLeaves(300, 'out')), [
    { hinge: [3600, 0], open: [3600, -300], closed: [3900, 0] },
    { hinge: [4500, 0], open: [4500, -600], closed: [3900, 0] }
  ])
})

test('a sliding Door and a Passage have no Leaf seen from above', () => {
  const slidingDoor = { ...livingRoomDoor, leaf: { kind: 'sliding' as const } }

  assert.deepEqual(leavesFromAbove(livingRoom, slidingDoor), [])
  assert.deepEqual(
    leavesFromAbove(livingRoom, { kind: 'passage', edge: 0, offset: 3600, width: 900, height: 2100 }),
    []
  )
})
