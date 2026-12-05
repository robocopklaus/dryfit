import { EndType, FillRule, getBounds, inflatePaths, JoinType, type Path64, type Paths64, union } from 'clipper2-ts'
import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
const tolerance = 5

const millimetres = z.int()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])

type Corner = z.infer<typeof footprintCorner>
type Edge = [Corner, Corner]

const edges = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

const hasNoShortEdges = (footprint: Corner[]): boolean =>
  edges(footprint).every(([[ax, ay], [bx, by]]) => Math.hypot(bx - ax, by - ay) >= tolerance)

/** Offsets round to whole units, so coordinates are doubled to shrink a region by half the tolerance. */
const toDoubledPath = (corners: Corner[]): Path64 => corners.map(([x, y]) => ({ x: x * 2, y: y * 2 }))

/** Whether a circle wider than the tolerance fits inside the region. */
const isThick = (region: Paths64): boolean =>
  inflatePaths(region, -tolerance, JoinType.Round, EndType.Polygon).length > 0

/** Whether the corners enclose a region thicker than the tolerance, wound either way. */
const hasEnclosedArea = (footprint: Corner[]): boolean => isThick(union([toDoubledPath(footprint)], FillRule.NonZero))

/** Whether the corners run counterclockwise: the region they wind around positively is thicker than the tolerance. */
const isCounterclockwise = (footprint: Corner[]): boolean =>
  isThick(union([toDoubledPath(footprint)], FillRule.Positive))

/** A clockwise rectangle around the path: adding it lowers the winding inside by one, so Positive keeps what is wound twice. */
const clockwiseFrame = (path: Path64): Path64 => {
  const { left, top, right, bottom } = getBounds(path)
  return [
    { x: left, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
    { x: right, y: top }
  ]
}

/** Whether every region the corners wind around the wrong way or twice is at most as thick as the tolerance. */
const hasNoThickOverlap = (footprint: Corner[]): boolean => {
  const path = toDoubledPath(footprint)
  return !isThick(union([path], FillRule.Negative)) && !isThick(union([path, clockwiseFrame(path)], FillRule.Positive))
}

const geometrySchema = z.strictObject({
  footprint: z
    .array(footprintCorner)
    // Each check relies on the ones before it passing, so a Footprint gets only its first error.
    .min(3, { abort: true })
    .refine(hasNoShortEdges, { message: `Footprint edges must be at least ${tolerance} mm long`, abort: true })
    .refine(hasEnclosedArea, { message: 'Footprint must enclose an area', abort: true })
    .refine(isCounterclockwise, { message: 'Footprint must be counterclockwise seen from above', abort: true })
    .refine(hasNoThickOverlap, 'Footprint must not intersect itself'),
  ceiling: z.tuple([z.array(ceilingCorner).min(3)])
})

export const roomSchema = geometrySchema.extend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
