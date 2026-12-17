import assert from 'node:assert/strict'
import type { Room, WholeHome } from '../src/domain/index.ts'
import { sampleHome } from './sample-home.ts'

/** A sample Room and the fields to change in it. */
export type RoomChange = [Room, object]

/**
 * The sample Home with each listed Room's fields changed as given, the rest kept. A listed Room is found by its Name,
 * as the sample Home may hold a copy of it. Its Name must belong to exactly one Room of the Home, and no Room may be
 * listed twice, so a change never goes unused.
 */
export const sampleHomeWith = (...changes: RoomChange[]): WholeHome => {
  const rooms = sampleHome.storeys.flatMap(storey => storey.rooms)
  for (const [changed] of changes)
    assert.equal(rooms.filter(room => room.name === changed.name).length, 1, `one Room is named ${changed.name}`)
  assert.equal(new Set(changes.map(([changed]) => changed.name)).size, changes.length, 'no Room is listed twice')
  return {
    ...sampleHome,
    storeys: sampleHome.storeys.map(storey => ({
      ...storey,
      rooms: storey.rooms.map(room => ({ ...room, ...changes.find(([changed]) => changed.name === room.name)?.[1] }))
    }))
  }
}
