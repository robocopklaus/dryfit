import {
  Clipper64,
  ClipType,
  difference,
  EndType,
  FillRule,
  getBounds,
  inflatePaths,
  intersect,
  JoinType,
  type Path64,
  type Paths64,
  union
} from 'clipper2-ts'
import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
const tolerance = 5

const millimetres = z.int()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])
const footprintEdge = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('wall') }),
  z.strictObject({ kind: z.literal('open'), railing: millimetres.optional() })
])

type Corner = z.infer<typeof footprintCorner>
type CeilingCorner = z.infer<typeof ceilingCorner>
type Edge = [Corner, Corner]
type Vector = [number, number, number]

const edgeSegments = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

const hasNoShortEdges = (footprint: Corner[]): boolean =>
  edgeSegments(footprint).every(([[ax, ay], [bx, by]]) => Math.hypot(bx - ax, by - ay) >= tolerance)

/** Offsets round to whole units, so coordinates are doubled to shrink a region by half the tolerance. */
const toDoubledPath = (corners: Corner[]): Path64 => corners.map(([x, y]) => ({ x: x * 2, y: y * 2 }))

/**
 * The paths' region grown by the tolerance, on doubled coordinates. An offset takes the winding of a
 * group of paths from one of them and shrinks the paths wound the other way, so the union first winds
 * every region the same way.
 */
const growByTolerance = (paths: Paths64): Paths64 =>
  inflatePaths(union(paths, FillRule.NonZero), 2 * tolerance, JoinType.Round, EndType.Polygon)

/** Whether a circle wider than the tolerance fits inside the region. */
const isThick = (region: Paths64): boolean =>
  inflatePaths(region, -tolerance, JoinType.Round, EndType.Polygon).length > 0

/** Whether the doubled path encloses a region thicker than the tolerance, wound either way. */
const hasEnclosedArea = (path: Path64): boolean => isThick(union([path], FillRule.NonZero))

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

const minus = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector => [ax - bx, ay - by, az - bz]

const cross = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector => [
  ay * bz - az * by,
  az * bx - ax * bz,
  ax * by - ay * bx
]

const dot = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): number => ax * bx + ay * by + az * bz

/**
 * Whether all corners lie within the tolerance of one plane. The thinnest slab holding the corners
 * is bounded by planes parallel to two lines through corners, so trying every pair of lines finds it.
 */
const isPlanar = (face: CeilingCorner[]): boolean => {
  const directions = face.flatMap((a, i) => face.slice(i + 1).map(b => minus(b, a)))
  return directions.some((u, i) =>
    directions.slice(i + 1).some(v => {
      const normal = cross(u, v)
      const heights = face.map(corner => dot(normal, corner) / Math.hypot(...normal))
      return Math.max(...heights) - Math.min(...heights) <= 2 * tolerance
    })
  )
}

/** A Ceiling face seen from above, doubled like a Footprint. */
const fromAbove = (face: CeilingCorner[]): Path64 => toDoubledPath(face.map(([x, y]): Corner => [x, y]))

/** Whether no point of the face lies more than the tolerance outside the Footprint, seen from above. */
const isInsideFootprint = (face: CeilingCorner[], footprint: Corner[]): boolean =>
  difference([fromAbove(face)], growByTolerance([toDoubledPath(footprint)]), FillRule.NonZero).length === 0

/** Whether the face overlaps the earlier faces seen from above by more than the tolerance. */
const hasThickOverlapWithEarlierFaces = (face: CeilingCorner[], earlierFaces: CeilingCorner[][]): boolean =>
  isThick(intersect([fromAbove(face)], earlierFaces.map(fromAbove), FillRule.NonZero))

/** Whether no point of the edge lies more than the tolerance outside the Ceiling, seen from above. */
const isUnderCeiling = (edge: Edge, ceilingWithTolerance: Paths64): boolean => {
  const clipper = new Clipper64()
  clipper.addOpenSubject([toDoubledPath(edge)])
  clipper.addClip(ceilingWithTolerance)
  const outside: Paths64 = []
  clipper.execute(ClipType.Difference, FillRule.NonZero, [], outside)
  return outside.length === 0
}

const geometrySchema = z
  .strictObject({
    footprint: z
      .array(footprintCorner)
      // Each check, and every check of the Ceiling against the Footprint, relies on the ones before it
      // passing, so a Footprint gets only its first error.
      .min(3, { abort: true })
      .refine(hasNoShortEdges, { message: `Footprint edges must be at least ${tolerance} mm long`, abort: true })
      .refine(footprint => hasEnclosedArea(toDoubledPath(footprint)), {
        message: 'Footprint must enclose an area',
        abort: true
      })
      .refine(isCounterclockwise, { message: 'Footprint must be counterclockwise seen from above', abort: true })
      .refine(hasNoThickOverlap, { message: 'Footprint must not intersect itself', abort: true }),
    edges: z.array(footprintEdge),
    ceiling: z.array(
      z
        .array(ceilingCorner)
        .min(3, { abort: true })
        .refine(face => hasEnclosedArea(fromAbove(face)), {
          message: 'Ceiling faces must enclose an area seen from above',
          abort: true
        })
        .refine(isPlanar, 'Ceiling faces must be planar')
        .refine(
          face => face.every(([, , height]) => height >= tolerance),
          `Ceiling faces must lie at least ${tolerance} mm above the Floor`
        )
    )
  })
  .superRefine(({ footprint, edges, ceiling }, context) => {
    const addIssue = (path: PropertyKey[], message: string) => context.addIssue({ code: 'custom', path, message })
    if (edges.length !== footprint.length) addIssue(['edges'], 'Edges must match the Footprint corners one to one')
    for (const [i, face] of ceiling.entries()) {
      if (!isInsideFootprint(face, footprint)) addIssue(['ceiling', i], 'Ceiling faces must lie inside the Footprint')
      if (hasThickOverlapWithEarlierFaces(face, ceiling.slice(0, i)))
        addIssue(['ceiling', i], 'Ceiling faces must not overlap seen from above')
    }
    const ceilingWithTolerance = growByTolerance(ceiling.map(fromAbove))
    for (const [i, segment] of edgeSegments(footprint).entries())
      if (edges[i]?.kind === 'wall' && !isUnderCeiling(segment, ceilingWithTolerance))
        addIssue(['edges', i], 'Walls must lie under the Ceiling along their whole length')
  })

export const roomSchema = geometrySchema.safeExtend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
