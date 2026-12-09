import type { Room, WholeHome } from '../src/domain/index.ts'
import { atticBedroom, atticStudy, coveredBalcony, kitchen, kitchenDiner, livingRoom, wall } from './sample-data.ts'

/** A cellar Room below the living room, its Ceiling rising 100 mm above the sample Home's Ground level. */
const storageRoom: Room = {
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

/** The sample Rooms on the Storeys they stand on, as the scripts save them, the cellar below the Ground level. */
export const sampleHome: WholeHome = {
  name: 'Sample home',
  groundLevel: -300,
  storeys: [
    { name: 'Cellar', elevation: -2400, rooms: [storageRoom] },
    { name: 'Ground floor', elevation: 0, rooms: [kitchen, coveredBalcony, livingRoom, kitchenDiner] },
    { name: 'Attic', elevation: 2800, rooms: [atticStudy, atticBedroom] }
  ]
}
