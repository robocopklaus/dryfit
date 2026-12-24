import type { Finish, Room } from '../src/domain/index.ts'
import { wall } from './sample-data.ts'

// The Finishes of the Study in the sample Home, apart from the Study, so the Rooms generated from it have none.

/** Its Floor's. */
export const lightOak: Finish = { colour: '#d8b98a', description: 'Light oak parquet' }
/** Its Walls' but one, and its Ceiling's. */
export const whitePaint: Finish = { colour: '#ffffff', description: 'White paint' }
/** Its gable Wall's with the Door, which a 3D view shows from where its camera starts. */
export const sageGreenPaint: Finish = { colour: '#a3b18a', description: 'Sage green paint' }
/** Its column's. */
export const oak: Finish = { colour: '#b08d57', description: 'Oak' }

/** An attic Room: knee walls, two slopes and a flat collar-beam ceiling between them, with a roof Window in the south slope and a column. */
export const atticStudy: Room = {
  name: 'Study',
  footprint: [
    [0, 0],
    [4200, 0],
    [4200, 3600],
    [0, 3600]
  ],
  edges: [wall, wall, wall, wall],
  ceiling: [
    [
      [0, 0, 800],
      [4200, 0, 800],
      [4200, 1600, 2400],
      [0, 1600, 2400]
    ],
    [
      [0, 1600, 2400],
      [4200, 1600, 2400],
      [4200, 2000, 2400],
      [0, 2000, 2400]
    ],
    [
      [0, 2000, 2400],
      [4200, 2000, 2400],
      [4200, 3600, 800],
      [0, 3600, 800]
    ]
  ],
  openings: [
    {
      kind: 'door',
      edge: 3,
      offset: 1500,
      width: 800,
      height: 2000,
      leaf: { kind: 'hinged', hinge: 'left', swing: 'in' }
    },
    { kind: 'window', edge: 1, offset: 1400, width: 800, sill: 900, height: 1100 },
    {
      kind: 'window',
      face: 0,
      corners: [
        [1500, 300],
        [2280, 300],
        [2280, 1300],
        [1500, 1300]
      ]
    }
  ],
  fixtures: [
    {
      kind: 'column',
      outline: [
        [2800, 1700],
        [2920, 1700],
        [2920, 1860],
        [2800, 1860]
      ]
    }
  ]
}

/** An attic Room under a pitched roof whose slopes were measured 3 mm short of its Walls and 3 mm apart at the ridge, as the Tolerance allows, with a Window in a gable Wall whose top runs 250 mm below the slope, and the Study's Window seen from this side. */
export const atticBedroom: Room = {
  name: 'Bedroom',
  footprint: [
    [4200, 0],
    [7400, 0],
    [7400, 3600],
    [4200, 3600]
  ],
  edges: [wall, wall, wall, wall],
  ceiling: [
    [
      [4203, 3, 1003],
      [7397, 3, 1003],
      [7397, 1799, 2799],
      [4203, 1799, 2799]
    ],
    [
      [4203, 1802, 2798],
      [7397, 1802, 2798],
      [7397, 3597, 1003],
      [4203, 3597, 1003]
    ]
  ],
  openings: [
    { kind: 'window', edge: 1, offset: 400, width: 1000, sill: 800, height: 350, farHeight: 1350, swing: 'in' },
    { kind: 'window', edge: 3, offset: 1400, width: 800, sill: 900, height: 1100 }
  ],
  fixtures: []
}
