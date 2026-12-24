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
 * Study's Finishes. The Storey's and the Home's pages show each Room's first Furnishing by Name, so one added to a furnished
 * Room takes a Name that sorts after the others', which keeps those pages as they are.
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
        { ...kitchen, furnishings: [pantry, smallTable, tightPantry] },
        { ...coveredBalcony, furnishings: [bench] },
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
          floorFinish: lightOak,
          wallFinish: whitePaint,
          ceilingFinish: whitePaint,
          edges: [wall, wall, wall, { kind: 'wall', finish: sageGreenPaint }],
          fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish: oak })),
          furnishings: [sideboards, readingCorner, wardrobes]
        },
        { ...atticBedroom, furnishings: [sideTables, tightBedroom, windowSeat] }
      ]
    }
  ]
}
