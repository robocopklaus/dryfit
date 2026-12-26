/** Pins where the rulers along a Room's Walls end: whether one meets another there, and how far it then reaches. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, livingRoom, openEdge, wall } from '../../../../scripts/sample-data.ts'
import { storageRoom } from '../../../../scripts/sample-cellar.ts'
import type { Room } from '../../../domain/index.ts'
import type { Point } from '../../../lib/geometry/index.ts'
import { wallRulersOf } from './-wall-rulers.ts'

/** How far each ruler reaches past its start and its end, to a thousandth, null at an end that meets no other. */
const lapsOf = (room: Room): (number | null)[][] =>
  wallRulersOf(room).map(({ laps }) => laps.map(lap => (lap === undefined ? null : Math.round(lap * 1000) / 1000)))

test('rulers reach past a corner by their breadth, and by none past a re-entrant one', () => {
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

test('at a corner cut off the rulers reach as far as their middle lines cross', () => {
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

/** The two rulers at a corner where the Wall turns by the angle, counterclockwise, the whole Room turned by the other. */
const rulersAtTurn = (turn: number, rotation: number) => {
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
  const [[, before], [after]] = [ruler.laps, next.laps]
  assert.ok(before !== undefined && after !== undefined)
  /** The middle of the round end, in halves of a ruler's breadth from the corner: along the Wall, and out of the Room. */
  const middleOfEnd = (along: number, direction: number): Point => {
    const [[ax, ay], [bx, by]] = [at(along, direction), at(1, direction - 90)]
    return [ax + bx, ay + by]
  }
  return { laps: [before, after], ends: [middleOfEnd(before - 1, 0), middleOfEnd(1 - after, turn)] }
}

const rotations = [0, 17, 45, 133, 271]

test('up to a turn of 120° the round ends of two rulers lie on one another, around one hinge', () => {
  for (const rotation of rotations)
    for (let turn = -120; turn <= 120; turn += 8) {
      const [[ax, ay] = [0, 0], [bx, by] = [9, 9]] = rulersAtTurn(turn, rotation).ends
      assert.ok(Math.hypot(ax - bx, ay - by) < 0.001, `turned by ${turn}°, the Room by ${rotation}°`)
    }
})

test('past a turn of 120° each ruler ends as it does at 120°', () => {
  for (const rotation of rotations)
    for (const turn of [121, 150, 175, -121, -150])
      for (const lap of rulersAtTurn(turn, rotation).laps)
        assert.equal(
          lap.toFixed(3),
          (1 + Math.sign(turn) * Math.sqrt(3)).toFixed(3),
          `turned by ${turn}°, the Room by ${rotation}°`
        )
})
