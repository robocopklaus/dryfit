import type { Room } from '../src/domain/index.ts'

type Edge = Room['edges'][number]

export const wall: Edge = { kind: 'wall' }
export const openEdge: Edge = { kind: 'open' }
const openEdgeWithRailing: Edge = { kind: 'open', railing: 1000 }

/** A Room with a flat Ceiling, a Beam spanning it, touching the Footprint at both ends, and a sliding Door to the Kitchen-diner. */
export const kitchen: Room = {
  name: 'Kitchen',
  footprint: [
    [6000, 0],
    [9200, 0],
    [9200, 2800],
    [6000, 2800]
  ],
  edges: [wall, wall, wall, wall],
  ceiling: [
    [
      [6000, 0, 2450],
      [9200, 0, 2450],
      [9200, 2800, 2450],
      [6000, 2800, 2450]
    ]
  ],
  openings: [{ kind: 'door', edge: 2, offset: 300, width: 900, height: 2100, leaf: { kind: 'sliding' } }],
  fixtures: [
    {
      kind: 'beam',
      outline: [
        [7500, 0],
        [7700, 0],
        [7700, 2800],
        [7500, 2800]
      ],
      lowerEdge: 2200
    }
  ]
}

/** The kitchen's Footprint listed clockwise, which is invalid. */
export const clockwiseFootprint: Room['footprint'] = [
  [6000, 0],
  [6000, 2800],
  [9200, 2800],
  [9200, 0]
]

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
    { kind: 'window', edge: 1, offset: 1400, width: 800, sill: 900, height: 1100, swing: 'in' },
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

/** A balcony with Railings on its Open edges, a Ceiling over its northern strip only and two columns under its front corners. */
export const coveredBalcony: Room = {
  name: 'Balcony',
  footprint: [
    [2500, -1500],
    [5500, -1500],
    [5500, 0],
    [2500, 0]
  ],
  edges: [openEdgeWithRailing, openEdgeWithRailing, wall, openEdgeWithRailing],
  ceiling: [
    [
      [2500, -600, 2500],
      [5500, -600, 2500],
      [5500, 0, 2500],
      [2500, 0, 2500]
    ]
  ],
  openings: [
    {
      kind: 'door',
      edge: 2,
      offset: 1000,
      width: 900,
      height: 2100,
      leaf: { kind: 'hinged', hinge: 'right', swing: 'out' }
    }
  ],
  fixtures: [
    {
      kind: 'column',
      outline: [
        [2500, -600],
        [2620, -600],
        [2620, -480],
        [2500, -480]
      ]
    },
    {
      kind: 'column',
      outline: [
        [5380, -600],
        [5500, -600],
        [5500, -480],
        [5380, -480]
      ]
    }
  ]
}

/**
 * An L-shaped Room with a Door of two Leaves, the balcony's Door seen from this side, a chimney, a Stair to the cellar
 * and a tiled stove in front of the chimney, touching it.
 */
export const livingRoom: Room = {
  name: 'Living room',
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
      [0, 0, 2500],
      [6000, 0, 2500],
      [6000, 3000, 2500],
      [3500, 3000, 2500],
      [3500, 5000, 2500],
      [0, 5000, 2500]
    ]
  ],
  openings: [
    {
      kind: 'door',
      edge: 0,
      offset: 3600,
      width: 900,
      height: 2100,
      leaf: { kind: 'hinged', hinge: 'left', swing: 'in' }
    },
    { kind: 'door', edge: 4, offset: 500, width: 1200, height: 2100, leaf: { kind: 'double', swing: 'in', split: 800 } }
  ],
  fixtures: [
    {
      kind: 'chimney',
      outline: [
        [2000, 2000],
        [2500, 2000],
        [2500, 2400],
        [2000, 2400]
      ]
    },
    {
      kind: 'stair',
      outline: [
        [400, 3600],
        [1400, 3600],
        [1400, 4800],
        [400, 4800]
      ]
    },
    {
      kind: 'plinth',
      outline: [
        [1900, 2400],
        [2600, 2400],
        [2600, 2900],
        [1900, 2900]
      ],
      upperEdge: 1200
    }
  ]
}

/** A Room with a flat Ceiling lowered over the fitted kitchen along its west Wall, so the Ceiling steps between its faces, and the Kitchen's Door seen from this side. */
export const kitchenDiner: Room = {
  name: 'Kitchen-diner',
  footprint: [
    [6000, 2800],
    [9200, 2800],
    [9200, 6000],
    [6000, 6000]
  ],
  edges: [wall, wall, wall, wall],
  ceiling: [
    [
      [6600, 2800, 2500],
      [9200, 2800, 2500],
      [9200, 6000, 2500],
      [6600, 6000, 2500]
    ],
    [
      [6000, 2800, 2200],
      [6600, 2800, 2200],
      [6600, 6000, 2200],
      [6000, 6000, 2200]
    ]
  ],
  openings: [{ kind: 'door', edge: 0, offset: 2000, width: 900, height: 2100, leaf: { kind: 'sliding' } }],
  fixtures: []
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
    { kind: 'window', edge: 3, offset: 1400, width: 800, sill: 900, height: 1100, swing: 'out' }
  ],
  fixtures: []
}

/** Every sample Room, in the order `generateRooms` draws them: reordering changes every generated Room. */
export const sampleRooms: Room[] = [kitchen, coveredBalcony, livingRoom, atticStudy, kitchenDiner, atticBedroom]
