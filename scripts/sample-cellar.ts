import type { Room } from '../src/domain/index.ts'
import { wall } from './sample-data.ts'

/** A cellar Room below the living room, wholly underground in the sample Home. */
export const storageRoom: Room = {
  name: 'Storage room',
  footprint: [
    [0, 0],
    [6000, 0],
    [6000, 3000],
    [0, 3000]
  ],
  edges: [wall, wall, wall, wall],
  ceiling: [
    [
      [0, 0, 2200],
      [6000, 0, 2200],
      [6000, 3000, 2200],
      [0, 3000, 2200]
    ]
  ],
  openings: [],
  fixtures: []
}
