import type { Room } from '../src/domain/index.ts'
import { wall } from './sample-data.ts'

/**
 * A cellar Room below the living room, wholly underground in the sample Home, with its Stair and its Footprint but for
 * what no other sample Room shows on its Plan: a corner cut off, a notch narrower than two rulers and a Door close to a
 * re-entrant corner.
 */
export const storageRoom: Room = {
  name: 'Storage room',
  footprint: [
    [0, 0],
    [2000, 0],
    [2000, 500],
    [2400, 500],
    [2400, 0],
    [5400, 0],
    [6000, 600],
    [6000, 3000],
    [3500, 3000],
    [3500, 5000],
    [0, 5000]
  ],
  edges: [wall, wall, wall, wall, wall, wall, wall, wall, wall, wall, wall],
  ceiling: [
    [
      [0, 0, 2200],
      [2000, 0, 2200],
      [2000, 500, 2200],
      [2400, 500, 2200],
      [2400, 0, 2200],
      [5400, 0, 2200],
      [6000, 600, 2200],
      [6000, 3000, 2200],
      [3500, 3000, 2200],
      [3500, 5000, 2200],
      [0, 5000, 2200]
    ]
  ],
  openings: [
    {
      kind: 'door',
      edge: 7,
      offset: 1600,
      width: 800,
      height: 2000,
      leaf: { kind: 'hinged', hinge: 'left', swing: 'in' }
    }
  ],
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
