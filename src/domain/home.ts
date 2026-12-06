import { z } from 'zod'
import type { Storey } from './storey.ts'

export const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: z.string().min(1)
})

/** A saved Home with its Storeys. */
export interface Home extends z.infer<typeof homeSchema> {
  id: string
  storeys: Storey[]
}
