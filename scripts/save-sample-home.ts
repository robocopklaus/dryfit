import { saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-data.ts'

interface RoomPage {
  name: string
  path: string
}

interface SavedSampleHome {
  homeId: string
  rooms: RoomPage[]
}

/** Saves the sample Home under the given name and returns its id with the path of each of its Rooms' pages. */
export const saveSampleHome = async (name: string): Promise<SavedSampleHome> => {
  const homeId = await saveHome({ name })
  const rooms: RoomPage[] = []
  for (const { rooms: storeyRooms, ...storey } of sampleHome.storeys) {
    const storeyId = await saveStorey(homeId, storey)
    for (const room of storeyRooms) {
      const path = `/homes/${homeId}/storeys/${storeyId}/rooms/${await saveRoom(storeyId, room)}`
      rooms.push({ name: room.name, path })
    }
  }
  return { homeId, rooms }
}
