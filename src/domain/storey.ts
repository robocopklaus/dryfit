import { z } from 'zod'
import { nameSchema } from './name.ts'
import type { SavedRoom } from './room.ts'

export const storeySchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  elevation: z.int32()
})

/** A saved Storey with its Rooms. */
export interface Storey extends z.infer<typeof storeySchema> {
  id: string
  slug: string
  rooms: SavedRoom[]
}
