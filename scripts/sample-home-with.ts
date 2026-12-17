import assert from 'node:assert/strict'
import type { Room, WholeHome } from '../src/domain/index.ts'
import { sampleHome } from './sample-home.ts'

/**
 * The sample Home with each listed Room's fields changed as given, the rest kept. A listed Room is found by its Name,
 * as the sample Home may hold a copy of it, and must name exactly one Room of the Home, so a change never goes unused.
 */
export const sampleHomeWith = (...changes: [Room, object][]): WholeHome => {
  const rooms = sampleHome.storeys.flatMap(storey => storey.rooms)
  for (const [changed] of changes)
    assert.equal(rooms.filter(room => room.name === changed.name).length, 1, `one Room is named ${changed.name}`)
  return {
    ...sampleHome,
    storeys: sampleHome.storeys.map(storey => ({
      ...storey,
      rooms: storey.rooms.map(room => ({ ...room, ...changes.find(([changed]) => changed.name === room.name)?.[1] }))
    }))
  }
}
