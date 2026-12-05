import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
const tolerance = 5

const millimetres = z.int()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])

type Corner = z.infer<typeof footprintCorner>
type Edge = [Corner, Corner]

/** The distance of point from the line through a and b, positive on its left. */
const signedDistance = ([ax, ay]: Corner, [bx, by]: Corner, [x, y]: Corner): number =>
  ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay)

/** Whether other crosses the line through edge, with both its ends more than the tolerance away from it. */
const isCrossedBy = ([a, b]: Edge, [c, d]: Edge): boolean => {
  const distances = [signedDistance(a, b, c), signedDistance(a, b, d)]
  return Math.min(...distances) < -tolerance && Math.max(...distances) > tolerance
}

const edges = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

const hasNoShortEdges = (footprint: Corner[]): boolean =>
  edges(footprint).every(([[ax, ay], [bx, by]]) => Math.hypot(bx - ax, by - ay) >= tolerance)

/** Edges sharing a corner never cross each other's line by more than the tolerance, so every pair can be checked. */
const isSimple = (footprint: Corner[]): boolean =>
  !edges(footprint).some((edge, i, all) =>
    all.slice(i + 1).some(other => isCrossedBy(edge, other) && isCrossedBy(other, edge))
  )

/** Whether the corners run counterclockwise: twice their signed area (shoelace formula) is positive. */
const isCounterclockwise = (footprint: Corner[]): boolean =>
  edges(footprint).reduce((sum, [[ax, ay], [bx, by]]) => sum + ax * by - bx * ay, 0) > 0

const geometrySchema = z.strictObject({
  footprint: z
    .array(footprintCorner)
    // Each check relies on the ones before it passing, so a Footprint gets only its first error.
    .min(3, { abort: true })
    .refine(hasNoShortEdges, { message: `Footprint edges must be at least ${tolerance} mm long`, abort: true })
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
