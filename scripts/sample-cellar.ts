import type { Room } from '../src/domain/index.ts'
import { wall } from './sample-data.ts'

/** A cellar Room below the living room, wholly underground in the sample Home, with its Footprint and its Stair. */
export const storageRoom: Room = {
  name: 'Storage room',
  footprint: [
    [0, 0],
    [6000, 0],
    [6000, 3000],
    [3500, 3000],
    [3500, 5000],
    [0, 5000]
  ],
  edges: [wall, wall, wall, wall, wall, wall],
  ceiling: [
    [
      [0, 0, 2200],
      [6000, 0, 2200],
      [6000, 3000, 2200],
      [3500, 3000, 2200],
      [3500, 5000, 2200],
      [0, 5000, 2200]
    ]
  ],
  openings: [],
  fixtures: [
    {
      kind: 'stair',
      outline: [
        [400, 3600],
        [1400, 3600],
        [1400, 4800],
        [400, 4800]
      ]
    }
  ]
}
