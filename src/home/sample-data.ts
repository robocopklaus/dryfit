import { saveHome, saveStorey } from './index.ts'

/** Saves the test Home with its ground floor Storey and returns the Storey's id. */
export const saveTestStorey = async (): Promise<string> => {
  const homeId = await saveHome({ name: 'Test home' })
  return saveStorey({ homeId, name: 'Ground floor', elevation: 0 })
}

export const wall = { kind: 'wall' }
export const openEdge = { kind: 'open' }
const openEdgeWithRailing = { kind: 'open', railing: 1000 }

export const kitchen = {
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
  ]
}

/** The kitchen's Footprint listed clockwise, which is invalid. */
export const clockwiseFootprint = [
  [6000, 0],
  [6000, 2800],
  [9200, 2800],
  [9200, 0]
]

/** An attic Room: knee walls, two slopes and a flat collar-beam ceiling between them. */
export const atticStudy = {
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
  ]
}

/** A balcony with Railings on its Open edges and a roof over its northern strip only. */
export const coveredBalcony = {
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
  ]
}
