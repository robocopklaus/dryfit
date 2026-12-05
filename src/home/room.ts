import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
const tolerance = 5

const millimetres = z.int()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])

type Corner = z.infer<typeof footprintCorner>
type Edge = [Corner, Corner]

/** The distance of point from the line through a and b, positive on its left. */
const side = ([ax, ay]: Corner, [bx, by]: Corner, [x, y]: Corner): number =>
  ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay)

/** Whether the line through edge puts the two ends of other more than the tolerance apart on either side. */
const straddles = ([a, b]: Edge, [c, d]: Edge): boolean => {
  const distances = [side(a, b, c), side(a, b, d)]
  return Math.min(...distances) < -tolerance && Math.max(...distances) > tolerance
}

const edges = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

/** Edges sharing a corner never straddle each other, so every pair can be checked. */
const isSimple = (footprint: Corner[]): boolean =>
  !edges(footprint).some((edge, i, all) =>
    all.slice(i + 1).some(other => straddles(edge, other) && straddles(other, edge))
  )

/** Whether the corners run counterclockwise: twice their signed area (shoelace formula) is positive. */
const isCounterclockwise = (footprint: Corner[]): boolean =>
  edges(footprint).reduce((sum, [[ax, ay], [bx, by]]) => sum + ax * by - bx * ay, 0) > 0

const geometrySchema = z.strictObject({
  footprint: z
    .array(footprintCorner)
    // A Footprint that is too short or intersects itself has no orientation, so it gets no second error.
    .min(3, { abort: true })
    .refine(isSimple, { message: 'Footprint must not intersect itself', abort: true })
    .refine(isCounterclockwise, 'Footprint must be counterclockwise seen from above'),
  ceiling: z.tuple([z.array(ceilingCorner).min(3)])
})

export const roomSchema = geometrySchema.extend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
