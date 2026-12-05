import { z } from 'zod'

const millimetres = z.int()
const corner = z.tuple([millimetres, millimetres])
const point = z.tuple([millimetres, millimetres, millimetres])

export const roomSchema = z.strictObject({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1),
  footprint: z.array(corner).min(3),
  ceiling: z.tuple([z.array(point).min(3)])
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = Omit<Room, 'id' | 'storeyId' | 'name'>
