import assert from 'node:assert/strict'
import { test } from 'node:test'
import { livingRoom } from '../../scripts/sample-data.ts'
import { leafFromAbove } from './index.ts'

// The Living room's Door to the Balcony runs from 3600 to 4500 along the Living room's south Wall, at y = 0, with the
// Living room to the north of it. Seen from inside, facing the Door, the left hand points east.
const [livingRoomDoor] = livingRoom.openings

/** The Living room's Door with its Leaf hinged on this side and swinging this way. */
const withLeaf = (hinge: 'left' | 'right', swing: 'in' | 'out') => ({
  ...livingRoomDoor,
  leaf: { kind: 'hinged' as const, hinge, swing }
})

test("a hinged Door's Leaf stands open at 90° on its hinge side, into the Room or out of it", () => {
  assert.deepEqual(leafFromAbove(livingRoom, withLeaf('left', 'in')), {
    hinge: [4500, 0],
    open: [4500, 900],
    closed: [3600, 0]
  })
  assert.deepEqual(leafFromAbove(livingRoom, withLeaf('left', 'out')), {
    hinge: [4500, 0],
    open: [4500, -900],
    closed: [3600, 0]
  })
  assert.deepEqual(leafFromAbove(livingRoom, withLeaf('right', 'in')), {
    hinge: [3600, 0],
    open: [3600, 900],
    closed: [4500, 0]
  })
  assert.deepEqual(leafFromAbove(livingRoom, withLeaf('right', 'out')), {
    hinge: [3600, 0],
    open: [3600, -900],
    closed: [4500, 0]
  })
})
