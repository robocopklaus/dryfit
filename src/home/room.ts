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
  pointInPolygon,
  PointInPolygonResult,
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
/** Into the Room or out of it. */
const swing = z.enum(['in', 'out'])
/** The Wall by its edge index, and the Opening's near side measured from the edge's start corner. */
const inWall = { edge: z.int(), offset: millimetres, width: millimetres, height: millimetres }
const wallOpening = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('door'),
    ...inWall,
    leaf: z.discriminatedUnion('kind', [
      // The hinge side is seen from inside the Room.
      z.strictObject({ kind: z.literal('hinged'), hinge: z.enum(['left', 'right']), swing }),
      z.strictObject({ kind: z.literal('sliding') })
    ])
  }),
  // A Window's height is measured from its sill.
  z.strictObject({ kind: z.literal('window'), ...inWall, sill: millimetres, swing }),
  z.strictObject({ kind: z.literal('passage'), ...inWall })
])

type Corner = z.infer<typeof footprintCorner>
type CeilingCorner = z.infer<typeof ceilingCorner>
type Edge = [Corner, Corner]
type Vector = [number, number, number]

const edgeSegments = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

const length = ([[ax, ay], [bx, by]]: Edge): number => Math.hypot(bx - ax, by - ay)

const hasNoShortEdges = (footprint: Corner[]): boolean =>
  edgeSegments(footprint).every(edge => length(edge) >= tolerance)

/** Offsets round to whole units, so coordinates are doubled to shrink a region by half the tolerance. */
const toDoubledPath = (corners: Corner[]): Path64 =>
  corners.map(([x, y]) => ({ x: Math.round(x * 2), y: Math.round(y * 2) }))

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

/** The parts of the doubled line inside the region, or outside it for a difference. */
const clipLine = (clipType: ClipType, line: Path64, region: Paths64): Paths64 => {
  const clipper = new Clipper64()
  clipper.addOpenSubject([line])
  clipper.addClip(region)
  const parts: Paths64 = []
  clipper.execute(clipType, FillRule.NonZero, [], parts)
  return parts
}

/** Whether no point of the edge lies more than the tolerance outside the Ceiling, seen from above. */
const isUnderCeiling = (edge: Edge, ceilingWithTolerance: Paths64): boolean =>
  clipLine(ClipType.Difference, toDoubledPath(edge), ceilingWithTolerance).length === 0

/** The height of the face above a point seen from above, on the plane Newell's method fits through its corners. */
const heightOnFace = (face: CeilingCorner[]) => {
  const [nx, ny, nz] = face.reduce<Vector>(
    ([sumX, sumY, sumZ], [x, y, height], i) => {
      const [nextX, nextY, nextHeight] = face[(i + 1) % face.length] ?? [x, y, height]
      return [
        sumX + (y - nextY) * (height + nextHeight),
        sumY + (height - nextHeight) * (x + nextX),
        sumZ + (x - nextX) * (y + nextY)
      ]
    },
    [0, 0, 0]
  )
  const [cx, cy, cz] = face
    .reduce<Vector>(([sumX, sumY, sumZ], [x, y, height]) => [sumX + x, sumY + y, sumZ + height], [0, 0, 0])
    .map(sum => sum / face.length)
  return ([x, y]: Corner): number => cz - (nx * (x - cx) + ny * (y - cy)) / nz
}

/**
 * Whether no point of the line at the given height lies more than the tolerance above the Ceiling. Near the
 * boundary between two faces the higher one counts. The faces above the line change only where it enters or
 * leaves one, so checking those points and the line's ends finds its lowest headroom.
 */
const isBelowCeiling = (line: Edge, height: number, ceiling: CeilingCorner[][]): boolean => {
  const faces = ceiling.map(face => ({ region: growByTolerance([fromAbove(face)]), heightAt: heightOnFace(face) }))
  const path = toDoubledPath(line)
  const points = [path, ...faces.flatMap(({ region }) => clipLine(ClipType.Intersection, path, region))].flat()
  return points.every(point => {
    const ceilingHeights = faces
      .filter(({ region }) => region.some(part => pointInPolygon(point, part) !== PointInPolygonResult.IsOutside))
      .map(({ heightAt }) => heightAt([point.x / 2, point.y / 2]))
    return height <= Math.max(...ceilingHeights) + tolerance
  })
}

/** The point at the given distance from the edge's start corner. */
const pointAlong = (edge: Edge, distance: number): Corner => {
  const [[ax, ay], [bx, by]] = edge
  const fraction = distance / length(edge)
  return [ax + (bx - ax) * fraction, ay + (by - ay) * fraction]
}

/** Whether no part of the span from offset to offset + width lies more than the tolerance beyond either end of the edge. */
const fitsAlong = (edge: Edge, offset: number, width: number): boolean =>
  offset >= -tolerance && offset + width <= length(edge) + tolerance

/** Issue params for a problem later checks can still compute around, so the checks reading its value run. */
const stillUsable = { isStillUsable: true }

/** A Room-wide issue that leaves the values it reports on usable. */
const usableIssue = (path: PropertyKey[], message: string) => ({
  code: 'custom' as const,
  path,
  message,
  params: stillUsable
})

/** Whether the issue leaves its value unusable for the checks that read it. An unknown key leaves the rest intact. */
const isUnusable = (issue: z.core.$ZodRawIssue): boolean =>
  issue.code !== 'unrecognized_keys' && !(issue.code === 'custom' && issue.params?.isStillUsable)

/** Whether no issue on the Room itself or on the given fields leaves them unusable. */
const areUsable = (issues: z.core.$ZodRawIssue[], fields: PropertyKey[]): boolean =>
  !issues.some(issue => {
    const [field] = issue.path ?? []
    return isUnusable(issue) && (field === undefined || fields.includes(field))
  })

/** Runs a check only while its value has no unusable issue, so each check can rely on the ones before it. */
const whenUsable = { when: ({ issues }: z.core.ParsePayload) => !issues.some(isUnusable) }

/** Runs a Room-wide check only while the fields it reads are usable. */
const whenFieldsUsable = (...fields: PropertyKey[]) => ({
  when: ({ issues }: z.core.ParsePayload) => areUsable(issues, fields)
})

const geometrySchema = z
  .strictObject({
    footprint: z
      .array(footprintCorner)
      .min(3)
      .refine(hasNoShortEdges, { message: `Footprint edges must be at least ${tolerance} mm long`, ...whenUsable })
      .refine(footprint => hasEnclosedArea(toDoubledPath(footprint)), {
        message: 'Footprint must enclose an area',
        ...whenUsable
      })
      .refine(isCounterclockwise, {
        message: 'Footprint must be counterclockwise seen from above',
        params: stillUsable,
        ...whenUsable
      })
      // A reversed Footprint is reported as clockwise only, so the check reads it counterclockwise.
      .refine(footprint => hasNoThickOverlap(isCounterclockwise(footprint) ? footprint : footprint.toReversed()), {
        message: 'Footprint must not intersect itself',
        ...whenUsable
      }),
    edges: z.array(footprintEdge),
    ceiling: z.array(
      z
        .array(ceilingCorner)
        .min(3)
        .refine(face => hasEnclosedArea(fromAbove(face)), {
          message: 'Ceiling faces must enclose an area seen from above',
          ...whenUsable
        })
        .refine(isPlanar, { message: 'Ceiling faces must be planar', params: stillUsable, ...whenUsable })
        .refine(face => face.every(([, , height]) => height >= tolerance), {
          message: `Ceiling faces must lie at least ${tolerance} mm above the Floor`,
          params: stillUsable,
          ...whenUsable
        })
    ),
    openings: z.array(wallOpening)
  })
  .refine(({ footprint, edges }) => edges.length === footprint.length, {
    path: ['edges'],
    message: 'Edges must match the Footprint corners one to one',
    ...whenFieldsUsable('footprint', 'edges')
  })
  .superRefine(
    ({ footprint, ceiling }, context) => {
      for (const [i, face] of ceiling.entries())
        if (!isInsideFootprint(face, footprint))
          context.addIssue(usableIssue(['ceiling', i], 'Ceiling faces must lie inside the Footprint'))
    },
    whenFieldsUsable('footprint', 'ceiling')
  )
  .superRefine(({ ceiling }, context) => {
    for (const [i, face] of ceiling.entries())
      if (hasThickOverlapWithEarlierFaces(face, ceiling.slice(0, i)))
        context.addIssue(usableIssue(['ceiling', i], 'Ceiling faces must not overlap seen from above'))
  }, whenFieldsUsable('ceiling'))
  .superRefine(
    ({ footprint, edges, ceiling }, context) => {
      const ceilingWithTolerance = growByTolerance(ceiling.map(fromAbove))
      for (const [i, segment] of edgeSegments(footprint).entries())
        if (edges[i]?.kind === 'wall' && !isUnderCeiling(segment, ceilingWithTolerance))
          context.addIssue(usableIssue(['edges', i], 'Walls must lie under the Ceiling along their whole length'))
    },
    whenFieldsUsable('footprint', 'edges', 'ceiling')
  )
  .superRefine(
    ({ footprint, edges, ceiling, openings }, context) => {
      // Each check of an Opening relies on the ones before it passing, so an Opening gets only its first error.
      const isCeilingUsable = areUsable(context.issues, ['ceiling'])
      for (const [i, opening] of openings.entries()) {
        const { edge, offset, width, height } = opening
        const segment = edgeSegments(footprint)[edge]
        const top = (opening.kind === 'window' ? opening.sill : 0) + height
        const message = !segment
          ? 'Openings must reference an existing edge'
          : edges[edge]?.kind !== 'wall'
            ? 'Openings must sit in a Wall, not an Open edge'
            : !fitsAlong(segment, offset, width)
              ? 'Openings must fit within their Wall'
              : isCeilingUsable &&
                  !isBelowCeiling([pointAlong(segment, offset), pointAlong(segment, offset + width)], top, ceiling)
                ? 'Openings must stay below the Ceiling'
                : undefined
        if (message) context.addIssue(usableIssue(['openings', i], message))
      }
    },
    whenFieldsUsable('footprint', 'edges', 'openings')
  )

export const roomSchema = geometrySchema.safeExtend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
