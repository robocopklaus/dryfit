import type { WholeHome } from '../src/domain/index.ts'
import { atticBedroom, atticStudy, lightOak, oak, sageGreenPaint, whitePaint } from './sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner, livingRoom, wall } from './sample-data.ts'
import { storageRoom } from './sample-cellar.ts'
import {
  bench,
  pantry,
  readingCorner,
  sampleProducts,
  sideboards,
  sideTables,
  smallTable,
  stoveShelf,
  summerSeating,
  tightBedroom,
  tightPantry,
  wardrobes,
  windowSeat
} from './sample-furnishings.ts'

/**
 * The sample Rooms on the Storeys they stand on, as the scripts save them, the cellar below the Ground level and the
 * ground floor at it, so its Floors lie in the plane of the ground, with the sample Products and Furnishings, and the
 * Study's and the Kitchen's Finishes. The Bedroom and the Living room have no Chosen Furnishing, so the pages show Rooms
 * that are open too.
 */
export const sampleHome: WholeHome = {
  name: 'Sample home',
  groundLevel: 0,
  products: sampleProducts,
  storeys: [
    { name: 'Cellar', elevation: -2400, rooms: [storageRoom] },
    {
      name: 'Ground floor',
      elevation: 0,
      rooms: [
        {
          ...kitchen,
          floorFinish: {
            colour: '#b8b4aa',
            description: 'Stone tiles',
            laidWith: { kind: 'tiles', length: 600, width: 600, along: 0 }
          },
          // Its Wall with the Door, which a 3D view shows from where its camera starts.
          edges: [
            wall,
            wall,
            {
              kind: 'wall',
              finish: {
                colour: '#f2f2ee',
                description: 'White tiles',
                laidWith: { kind: 'tiles', length: 600, width: 300 }
              }
            },
            wall
          ],
          furnishings: [pantry, smallTable, tightPantry],
          chosenFurnishing: smallTable.name
        },
        { ...coveredBalcony, furnishings: [bench], chosenFurnishing: bench.name },
        { ...livingRoom, furnishings: [stoveShelf, summerSeating] },
        kitchenDiner
      ]
    },
    {
      name: 'Attic',
      elevation: 2800,
      rooms: [
        {
          ...atticStudy,
          floorFinish: { ...lightOak, laidWith: { kind: 'boards', length: 2200, width: 180, along: 0 } },
          wallFinish: whitePaint,
          ceilingFinish: whitePaint,
          edges: [wall, wall, wall, { kind: 'wall', finish: sageGreenPaint }],
          fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish: oak })),
          furnishings: [sideboards, readingCorner, wardrobes],
          chosenFurnishing: sideboards.name
        },
        { ...atticBedroom, furnishings: [sideTables, tightBedroom, windowSeat] }
      ]
    }
  ]
}
