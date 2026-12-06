import { z } from 'zod'
import type { Room } from './room.ts'

export const storeySchema = z.strictObject({
  id: z.uuid().optional(),
  homeId: z.uuid(),
  name: z.string().min(1),
  elevation: z.int()
})

/** A saved Storey with its Rooms. */
export interface Storey extends z.infer<typeof storeySchema> {
  id: string
  rooms: Room[]
}
