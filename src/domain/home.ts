import { z } from 'zod'
import { nameSchema } from './name.ts'
import type { Storey } from './storey.ts'

export const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema
})

/** A saved Home with its Storeys. */
export interface Home extends z.infer<typeof homeSchema> {
  id: string
  slug: string
  storeys: Storey[]
}
