/** Pins where the rulers along a Room's Walls end: whether one meets another there, and how far it then reaches. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, livingRoom, openEdge, wall } from '../../../../scripts/sample-data.ts'
import { storageRoom } from '../../../../scripts/sample-cellar.ts'
import type { Room } from '../../../domain/index.ts'
import type { Point } from '../../../lib/geometry/index.ts'
import { wallRulersOf } from './-wall-rulers.ts'

/** How far each ruler reaches past its start and its end, in halves of its breadth, null at an end that meets no other. */
const lapsOf = (room: Room): (number | null)[][] =>
  wallRulersOf(room).map(({ laps }) => laps.map(lap => (lap === undefined ? null : Math.round(lap * 1000) / 1000)))

test('rulers reach past a right-angled corner by their breadth, and past a re-entrant one not at all', () => {
  // By Wall, from (0, 0) on; the corner at (3500, 3000) is re-entrant, and two Walls are broken by a Door.
  assert.deepEqual(lapsOf(livingRoom), [
    [2, null],
    [null, 2],
    [2, 2],
    [2, 0],
    [0, 2],
    [2, null],
    [null, 2],
    [2, 2]
  ])
})

test('at a corner cut off the rulers reach less far than past a right-angled one', () => {
  // The slanted Wall from (5400, 0) to (6000, 600) turns by 45° at both ends: 1 + tan 22.5°.
  assert.deepEqual(
    wallRulersOf(storageRoom)
      .find(({ segment: [[x]] }) => x === 5400)
      ?.laps.map(lap => lap?.toFixed(3)),
    ['1.414', '1.414']
  )
})

test('a ruler meets none beside an Open edge', () => {
  assert.deepEqual(lapsOf(coveredBalcony), [
    [null, null],
    [null, null]
  ])
})

test('a ruler meets none at a corner an Opening of the next Wall reaches', () => {
  const door = livingRoom.openings.find(opening => 'edge' in opening && opening.edge === 0)
  assert.ok(door)
  const laps = lapsOf({ ...livingRoom, openings: [{ ...door, offset: 0 }] })
  // The first Wall's one Stretch starts beyond the Door, and the last Wall's ruler ends beside it.
  assert.deepEqual(
    [laps[0], laps.at(-1)],
    [
      [null, 2],
      [2, null]
    ]
  )
})

test('a ruler meets none across an Opening, however narrow', () => {
  const door = livingRoom.openings.find(opening => 'edge' in opening && opening.edge === 0)
  assert.ok(door)
  assert.deepEqual(lapsOf({ ...livingRoom, openings: [{ ...door, width: 10 }] }).slice(0, 2), [
    [2, null],
    [null, 2]
  ])
})

test('the rulers of a turned Room meet where those of the unturned one do', () => {
  // Turning leaves a rounding error between a corner and the end of a Stretch that reaches it.
  for (let degrees = 1; degrees < 360; degrees++) {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    const footprint = storageRoom.footprint.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos])
    assert.deepEqual(lapsOf({ ...storageRoom, footprint }), lapsOf(storageRoom), `turned by ${degrees}°`)
  }
})

/**
 * How far two rulers reach past a corner where the Footprint turns by an angle, counterclockwise, and where the middles
 * of their round ends lie there, the whole Room turned by a rotation.
 */
const endsAtTurn = (turn: number, rotation: number) => {
  const at = (length: number, degrees: number): Point => {
    const radians = ((degrees + rotation) * Math.PI) / 180
    return [length * Math.cos(radians), length * Math.sin(radians)]
  }
  // Around a re-entrant corner the Room reaches on, beyond what the two Walls enclose.
  const around = turn < 0 ? [at(4000, -45), at(4000, 45), at(4000, 135)] : []
  const footprint = [at(1000, 180), at(0, 0), at(1000, turn), ...around]
  const edges = footprint.map((_, i) => (i < 2 ? wall : openEdge))
  const [ruler, next] = wallRulersOf({ ...storageRoom, footprint, edges, openings: [], fixtures: [] })
  assert.ok(ruler && next)
  const [[, lap], [nextLap]] = [ruler.laps, next.laps]
  assert.ok(lap !== undefined && nextLap !== undefined)
  /** The middle of the round end, in halves of a ruler's breadth from the corner: along the Wall, and out of the Room. */
  const middleOfEnd = (along: number, direction: number): Point => {
    const [[ax, ay], [bx, by]] = [at(along, direction), at(1, direction - 90)]
    return [ax + bx, ay + by]
  }
  return { laps: [lap, nextLap], middles: [middleOfEnd(lap - 1, 0), middleOfEnd(1 - nextLap, turn)] }
}

const rotations = [0, 17, 45, 133, 271]

test('up to a turn of 120° the round ends of two rulers lie on one another', () => {
  for (const rotation of rotations)
    for (let turn = -120; turn <= 120; turn += 8) {
      const [[ax, ay] = [0, 0], [bx, by] = [9, 9]] = endsAtTurn(turn, rotation).middles
      assert.ok(Math.hypot(ax - bx, ay - by) < 0.001, `turned by ${turn}°, the Room by ${rotation}°`)
    }
})

test('past a turn of 120° each ruler ends as it does at 120°', () => {
  for (const rotation of rotations)
    for (const turn of [121, 150, 175, -121, -150])
      for (const reach of endsAtTurn(turn, rotation).laps)
        assert.equal(
          reach.toFixed(3),
          (1 + Math.sign(turn) * Math.sqrt(3)).toFixed(3),
          `turned by ${turn}°, the Room by ${rotation}°`
        )
})
