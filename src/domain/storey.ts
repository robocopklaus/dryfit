import { z } from 'zod'
import type { Point3 } from '../lib/geometry/index.ts'
import { nameSchema } from './name.ts'
import type { SavedRoom } from './room.ts'
import { type Surface, surfacesOf } from './surfaces.ts'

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

/** The surfaces of the Storey's Rooms in the Home's frame, z up from the Home's reference level: raised by its elevation. */
export const surfacesInHome = ({ elevation, rooms }: Storey): Surface[] => {
  const raise = (points: Point3[]): Point3[] => points.map(([x, y, height]): Point3 => [x, y, height + elevation])
  return rooms
    .flatMap(surfacesOf)
    .map(surface => ({ ...surface, corners: raise(surface.corners), holes: surface.holes.map(raise) }))
}
