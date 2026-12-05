import { z } from 'zod'

const millimetres = z.int()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])

const geometrySchema = z.strictObject({
  footprint: z.array(footprintCorner).min(3),
  ceiling: z.tuple([z.array(ceilingCorner).min(3)])
})

export const roomSchema = geometrySchema.extend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
