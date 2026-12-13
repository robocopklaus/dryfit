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
 * An L-shaped Room with an Unmeasured Door of two Leaves, the balcony's Door seen from this side, a chimney, a Stair to
 * the cellar and an Unmeasured tiled stove in front of the chimney, touching it.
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
    {
      kind: 'door',
      edge: 4,
      offset: 500,
      width: 1200,
      height: 2100,
      leaf: { kind: 'double', swing: 'in', split: 800 },
      isMeasured: false
    }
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
      upperEdge: 1200,
      isMeasured: false
    }
  ]
}

/** A Room with an Unmeasured Footprint and a flat Ceiling lowered over the fitted kitchen along its west Wall, so the Ceiling steps between its faces, and the Kitchen's Door seen from this side. */
export const kitchenDiner: Room = {
  name: 'Kitchen-diner',
  footprint: [
    [6000, 2800],
    [9200, 2800],
    [9200, 6000],
    [6000, 6000]
  ],
  isFootprintMeasured: false,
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
