/** Saves the sample Rooms in a new Home and prints each Room's id and name. */
import { db, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { atticBedroom, atticStudy, coveredBalcony, kitchen, kitchenDiner, livingRoom } from './sample-data.ts'

try {
  const homeId = await saveHome({ name: 'Sample home' })
  const storeyId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
  for (const room of [kitchen, coveredBalcony, livingRoom, atticStudy, kitchenDiner, atticBedroom])
    console.log(`${await saveRoom(storeyId, room)} ${room.name}`)
} finally {
  await db.$client.end()
}
