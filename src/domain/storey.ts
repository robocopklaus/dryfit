import { z } from 'zod'
import type { SavedRoom } from './room.ts'

export const storeySchema = z.strictObject({
  id: z.uuid().optional(),
  name: z.string().min(1),
  elevation: z.int()
})

/** A saved Storey with its Rooms. */
export interface Storey extends z.infer<typeof storeySchema> {
  id: string
  rooms: SavedRoom[]
}
