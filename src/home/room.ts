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
  type Point64,
  union
} from 'clipper2-ts'
import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
const tolerance = 5

const millimetres = z.int()
/** A length is positive, unlike a coordinate or an offset along an edge. */
const length = millimetres.positive()
const footprintCorner = z.tuple([millimetres, millimetres])
const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])
const footprintEdge = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('wall') }),
  z.strictObject({ kind: z.literal('open'), railing: length.optional() })
])
/** Into the Room or out of it. */
const swing = z.enum(['in', 'out'])
/** The Wall by its edge index, and the Opening's near side measured from the edge's start corner. */
const wallOpeningFields = { edge: z.int(), offset: millimetres, width: length, height: length }
const wallOpening = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('door'),
    ...wallOpeningFields,
    leaf: z.discriminatedUnion('kind', [
      // The hinge side is seen from inside the Room.
      z.strictObject({ kind: z.literal('hinged'), hinge: z.enum(['left', 'right']), swing }),
      z.strictObject({ kind: z.literal('sliding') })
    ])
  }),
  // A Window's height is measured from its sill, which may sit at the Floor.
  z.strictObject({ kind: z.literal('window'), ...wallOpeningFields, sill: millimetres.nonnegative(), swing }),
  z.strictObject({ kind: z.literal('passage'), ...wallOpeningFields })
])
/** The Ceiling face by its index, and the Window's rectangle seen from above. */
const roofWindow = z.strictObject({
  kind: z.literal('window'),
  face: z.int(),
  corners: z.array(footprintCorner).length(4)
})
type Corner = z.infer<typeof footprintCorner>
type FootprintEdge = z.infer<typeof footprintEdge>
type WallOpening = z.infer<typeof wallOpening>
type RoofWindow = z.infer<typeof roofWindow>
type CeilingCorner = z.infer<typeof ceilingCorner>
type Edge = [Corner, Corner]
type Vector = [number, number, number]

const edgeSegments = (corners: Corner[]): Edge[] =>
  corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner])

const edgeLength = ([[ax, ay], [bx, by]]: Edge): number => Math.hypot(bx - ax, by - ay)

/** Minimum size: whether every edge is at least as long as the tolerance. */
const hasNoShortEdges = (footprint: Corner[]): boolean =>
  edgeSegments(footprint).every(edge => edgeLength(edge) >= tolerance)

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

/** Minimum size: whether the corners enclose a region thicker than the tolerance, wound either way. */
const hasEnclosedArea = (corners: Corner[]): boolean => isThick(union([toDoubledPath(corners)], FillRule.NonZero))

/** No overlap: whether the corners run counterclockwise, winding positively around a region thicker than the tolerance. */
const isCounterclockwise = (corners: Corner[]): boolean => isThick(union([toDoubledPath(corners)], FillRule.Positive))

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

/** No overlap: whether every region the corners wind around the wrong way or twice is at most as thick as the tolerance. */
const hasNoThickOverlap = (corners: Corner[]): boolean => {
  const path = toDoubledPath(corners)
  return !isThick(union([path], FillRule.Negative)) && !isThick(union([path, clockwiseFrame(path)], FillRule.Positive))
}

/** No overlap for corners that may run either way: wrong means against their prevailing direction. */
const hasNoThickOverlapEitherWay = (corners: Corner[]): boolean =>
  hasNoThickOverlap(isCounterclockwise(corners) ? corners : corners.toReversed())

const minus = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector => [ax - bx, ay - by, az - bz]

const cross = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector => [
  ay * bz - az * by,
  az * bx - ax * bz,
  ax * by - ay * bx
]

const dot = ([ax, ay, az]: Vector, [bx, by, bz]: Vector): number => ax * bx + ay * by + az * bz

/**
 * Planar: whether all corners lie within the tolerance of one plane. The thinnest slab holding the corners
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

/** A Ceiling face seen from above. */
const seenFromAbove = (face: CeilingCorner[]): Corner[] => face.map(([x, y]): Corner => [x, y])

/** No overlap: whether the face overlaps the earlier faces by more than the tolerance. */
const hasThickOverlapWithEarlierFaces = (face: Corner[], earlierFaces: Corner[][]): boolean =>
  isThick(intersect([toDoubledPath(face)], earlierFaces.map(toDoubledPath), FillRule.NonZero))

/** The parts of the doubled line inside the region, or outside it for a difference. */
const clipLine = (clipType: ClipType, line: Path64, region: Paths64): Paths64 => {
  const clipper = new Clipper64()
  clipper.addOpenSubject([line])
  clipper.addClip(region)
  const parts: Paths64 = []
  clipper.execute(clipType, FillRule.NonZero, [], parts)
  return parts
}

/**
 * The corners' boundary on doubled coordinates, checked as well as their area, as corners enclosing no area have none
 * to check. Two corners are a line, left open: running back along it would leave a stray point where it turns on a
 * region's edge.
 */
const toDoubledBoundary = (corners: Corner[]): Path64 => {
  const path = toDoubledPath(corners)
  return corners.length > 2 ? [...path, ...path.slice(0, 1)] : path
}

/** Lies inside or fits: whether no point of the corners lies more than the tolerance outside the regions. */
const isInside = (corners: Corner[], regions: Corner[][]): boolean => {
  const regionsWithTolerance = growByTolerance(regions.map(toDoubledPath))
  return (
    difference([toDoubledPath(corners)], regionsWithTolerance, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Difference, toDoubledBoundary(corners), regionsWithTolerance).length === 0
  )
}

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
 * The part of the face's doubled region where its plane lies no more than the tolerance below the height: the region
 * clipped by its bounding box cut along the plane's contour line at that height.
 */
const whereFaceReaches = (face: CeilingCorner[], region: Paths64, height: number): Paths64 => {
  const heightAt = heightOnFace(face)
  const headroom = ({ x, y }: Point64): number => heightAt([x / 2, y / 2]) + tolerance - height
  const { left, top, right, bottom } = getBounds(region.flat())
  const box: Path64 = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ]
  const reachingSide = box.flatMap((point, i) => {
    const next = box[(i + 1) % box.length] ?? point
    const [here, there] = [headroom(point), headroom(next)]
    const kept = here >= 0 ? [point] : []
    if (here >= 0 === there >= 0) return kept
    const along = here / (here - there)
    const crossing = {
      x: Math.round(point.x + along * (next.x - point.x)),
      y: Math.round(point.y + along * (next.y - point.y))
    }
    return [...kept, crossing]
  })
  return intersect(region, [reachingSide], FillRule.NonZero)
}

/**
 * Lies inside or fits: whether no point of the area the corners enclose, or of the line two corners form, lies more
 * than the tolerance above the Ceiling at the given height. Each face counts over its region grown by the tolerance, as
 * ADR 0001 sets out, so the corners must not touch the part of those regions that no face reaches. A point under no
 * face is left to other checks.
 */
const isBelowCeiling = (corners: Corner[], height: number, ceiling: CeilingCorner[][]): boolean => {
  const faces = ceiling.map(face => ({ face, region: growByTolerance([toDoubledPath(seenFromAbove(face))]) }))
  const tooLow = difference(
    faces.flatMap(({ region }) => region),
    faces.flatMap(({ face, region }) => whereFaceReaches(face, region, height)),
    FillRule.NonZero
  )
  return (
    intersect([toDoubledPath(corners)], tooLow, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Intersection, toDoubledBoundary(corners), tooLow).length === 0
  )
}

/** The point at the given distance from the edge's start corner. */
const pointAlong = (edge: Edge, distance: number): Corner => {
  const [[ax, ay], [bx, by]] = edge
  const fraction = distance / edgeLength(edge)
  return [ax + (bx - ax) * fraction, ay + (by - ay) * fraction]
}

/**
 * Lies inside or fits: whether no part of the span from offset to offset + width lies more than the tolerance beyond
 * either end of the edge.
 */
const isWithinEdge = (edge: Edge, offset: number, width: number): boolean =>
  offset >= -tolerance && offset + width <= edgeLength(edge) + tolerance

/** The first problem of an Opening in a Wall, as each check relies on the ones before it, or undefined when it has none. */
const wallOpeningIssue = (
  opening: WallOpening,
  footprint: Corner[],
  edges: FootprintEdge[],
  ceiling: CeilingCorner[][] | undefined
): string | undefined => {
  const { edge, offset, width, height } = opening
  const segment = edgeSegments(footprint)[edge]
  if (!segment || !edges[edge]) return 'Openings must reference an existing edge'
  if (edges[edge].kind !== 'wall') return 'Openings must sit in a Wall, not an Open edge'
  if (!isWithinEdge(segment, offset, width)) return 'Openings must fit within their Wall'
  const top = (opening.kind === 'window' ? opening.sill : 0) + height
  if (ceiling && !isBelowCeiling([pointAlong(segment, offset), pointAlong(segment, offset + width)], top, ceiling))
    return 'Openings must stay below the Ceiling'
  return undefined
}

/**
 * An Opening with a face sits in the Ceiling, where only a Window may. A Door or Passage there gets that one issue
 * and no other; every other Opening is checked against the shape its place calls for. The shape is picked by hand,
 * since a union would hide the issues of the shape that fits behind a single invalid_union.
 */
const openingSchema = z.custom<WallOpening | RoofWindow>().superRefine((value: unknown, context) => {
  const isInCeiling = typeof value === 'object' && value !== null && 'face' in value
  if (isInCeiling && 'kind' in value && (value.kind === 'door' || value.kind === 'passage'))
    return context.addIssue('Only Windows may sit in the Ceiling')
  for (const issue of (isInCeiling ? roofWindow : wallOpening).safeParse(value).error?.issues ?? [])
    context.addIssue({ ...issue })
})

/**
 * Rectangle: whether every corner lies within the tolerance of a rectangle with its corners in the same order: the
 * one centred on the corners' mean whose diagonals keep their directions and take their mean length.
 */
const isRectangle = (corners: Corner[]): boolean => {
  const [sumX, sumY] = corners.reduce(([x, y], [cornerX, cornerY]) => [x + cornerX, y + cornerY], [0, 0])
  const [centreX, centreY] = [sumX / corners.length, sumY / corners.length]
  // Each diagonal runs from the opposite corner to the corner, so each one appears twice.
  const diagonals = corners.map((corner, i): Edge => [corners[(i + 2) % corners.length] ?? corner, corner])
  const halfDiagonal = diagonals.reduce((sum, diagonal) => sum + edgeLength(diagonal), 0) / diagonals.length / 2
  return diagonals.every(diagonal => {
    const [[fromX, fromY], [x, y]] = diagonal
    const scale = halfDiagonal / edgeLength(diagonal)
    return Math.hypot(centreX + (x - fromX) * scale - x, centreY + (y - fromY) * scale - y) <= tolerance
  })
}

/**
 * The first problem of a Window in the Ceiling, as each check relies on the ones before it, or undefined when it has
 * none. A face that cannot be used is not read.
 */
const roofWindowIssue = (
  { face, corners }: RoofWindow,
  ceiling: CeilingCorner[][],
  isFaceUsable: boolean
): string | undefined => {
  const faceCorners = ceiling[face]
  if (faceCorners === undefined) return 'Roof Windows must reference an existing Ceiling face'
  if (!isRectangle(corners)) return 'Roof Windows must be rectangles seen from above'
  if (isFaceUsable && !isInside(corners, [seenFromAbove(faceCorners)]))
    return 'Roof Windows must lie inside their Ceiling face'
  return undefined
}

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

const isPrefix = (prefix: PropertyKey[], path: PropertyKey[]): boolean => prefix.every((key, i) => key === path[i])

/** Whether the issue leaves the value at the path unusable: it sits on that value, inside it or on one containing it. */
const isUnusableAt = (issue: z.core.$ZodRawIssue, path: PropertyKey[]): boolean =>
  isUnusable(issue) && (isPrefix(issue.path ?? [], path) || isPrefix(path, issue.path ?? []))

/** Whether the issue leaves the list in the field unusable as a whole, not just one of its items. */
const isUnusableList = (issue: z.core.$ZodRawIssue, field: PropertyKey): boolean =>
  isUnusable(issue) && isPrefix(issue.path ?? [], [field])

/**
 * Runs a check only while its value has no unusable issue, so each check can rely on the ones before it. Checks are
 * gated this way rather than with `abort: true`: once any issue aborts, Zod skips every check that has a `when`, and
 * a `when` runs even after a type error, so it alone decides what a check may read.
 */
const whenUsable = { when: ({ issues }: z.core.ParsePayload) => !issues.some(isUnusable) }

/** Runs a Room-wide check only while the fields it reads are usable. */
const whenUsableAt = (...fields: PropertyKey[]) => ({
  when: ({ issues }: z.core.ParsePayload) => !issues.some(issue => fields.some(field => isUnusableAt(issue, [field])))
})

/** The Ceiling faces by index, leaving out each face an issue left unusable. */
const usableFaces = (ceiling: CeilingCorner[][], issues: z.core.$ZodRawIssue[]): [number, CeilingCorner[]][] =>
  [...ceiling.entries()].filter(([i]) => !issues.some(issue => isUnusableAt(issue, ['ceiling', i])))

/** A Fixture's outline seen from above. Its issues leave it usable, so it is still checked against the Footprint. */
const fixtureOutline = z
  .array(footprintCorner)
  .min(3)
  .refine(hasEnclosedArea, {
    message: 'Fixtures must enclose an area seen from above',
    params: stillUsable,
    ...whenUsable
  })
  .refine(hasNoThickOverlapEitherWay, {
    message: 'Fixtures must not intersect themselves seen from above',
    params: stillUsable,
    ...whenUsable
  })
/** A Fixture blocks its outline seen from above up to the Ceiling: from the Floor, or for a Beam from its lower edge. */
const fixtureSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['chimney', 'column', 'stair']), outline: fixtureOutline }),
  z.strictObject({ kind: z.literal('beam'), outline: fixtureOutline, lowerEdge: length })
])
type Fixture = z.infer<typeof fixtureSchema>

/** The first problem of a Fixture, as each check relies on the ones before it, or undefined when it has none. */
const fixtureIssue = (
  fixture: Fixture,
  footprint: Corner[],
  ceiling: CeilingCorner[][] | undefined
): string | undefined => {
  if (!isInside(fixture.outline, [footprint])) return 'Fixtures must lie inside the Footprint'
  if (fixture.kind !== 'beam' || !ceiling) return undefined
  if (!isInside(fixture.outline, ceiling.map(seenFromAbove)))
    return 'Beams must lie under the Ceiling over their whole outline'
  if (!isBelowCeiling(fixture.outline, fixture.lowerEdge, ceiling)) return 'Beams must hang below the Ceiling'
  return undefined
}

const geometrySchema = z
  .strictObject({
    footprint: z
      .array(footprintCorner)
      .min(3)
      .refine(hasNoShortEdges, { message: `Footprint edges must be at least ${tolerance} mm long`, ...whenUsable })
      .refine(hasEnclosedArea, { message: 'Footprint must enclose an area', ...whenUsable })
      .refine(isCounterclockwise, {
        message: 'Footprint must be counterclockwise seen from above',
        params: stillUsable,
        ...whenUsable
      })
      // A reversed Footprint is reported as clockwise only, so the check reads it counterclockwise.
      .refine(hasNoThickOverlapEitherWay, {
        message: 'Footprint must not intersect itself',
        ...whenUsable
      }),
    edges: z.array(footprintEdge),
    ceiling: z.array(
      z
        .array(ceilingCorner)
        .min(3)
        .refine(face => hasEnclosedArea(seenFromAbove(face)), {
          message: 'Ceiling faces must enclose an area seen from above',
          ...whenUsable
        })
        .refine(face => hasNoThickOverlapEitherWay(seenFromAbove(face)), {
          message: 'Ceiling faces must not intersect themselves seen from above',
          ...whenUsable
        })
        .refine(isPlanar, { message: 'Ceiling faces must be planar', params: stillUsable, ...whenUsable })
        .refine(face => face.every(([, , height]) => height >= tolerance), {
          message: `Ceiling faces must lie at least ${tolerance} mm above the Floor`,
          params: stillUsable,
          ...whenUsable
        })
    ),
    openings: z.array(openingSchema),
    fixtures: z.array(fixtureSchema)
  })
  .refine(({ footprint, edges }) => edges.length === footprint.length, {
    path: ['edges'],
    message: 'Edges must match the Footprint corners one to one',
    params: stillUsable,
    ...whenUsableAt('footprint', 'edges')
  })
  .superRefine(
    ({ footprint, ceiling }, context) => {
      for (const [i, face] of usableFaces(ceiling, context.issues))
        if (!isInside(seenFromAbove(face), [footprint]))
          context.addIssue(usableIssue(['ceiling', i], 'Ceiling faces must lie inside the Footprint'))
    },
    // Each face is checked unless it is unusable, so only a problem with the list or the Footprint skips them all.
    {
      when: ({ issues }: z.core.ParsePayload) =>
        !issues.some(issue => isUnusableList(issue, 'ceiling') || isUnusableAt(issue, ['footprint']))
    }
  )
  .superRefine(
    ({ ceiling }, context) => {
      const faces = usableFaces(ceiling, context.issues)
      for (const [j, [i, face]] of faces.entries()) {
        const earlierFaces = faces.slice(0, j).map(([, earlierFace]) => seenFromAbove(earlierFace))
        if (hasThickOverlapWithEarlierFaces(seenFromAbove(face), earlierFaces))
          context.addIssue(usableIssue(['ceiling', i], 'Ceiling faces must not overlap seen from above'))
      }
    },
    // Unusable faces are left out, so only a problem with the list skips them all.
    { when: ({ issues }: z.core.ParsePayload) => !issues.some(issue => isUnusableList(issue, 'ceiling')) }
  )
  .superRefine(
    ({ footprint, edges, ceiling }, context) => {
      const facesFromAbove = ceiling.map(seenFromAbove)
      for (const [i, segment] of edgeSegments(footprint).entries())
        if (edges[i]?.kind === 'wall' && !isInside(segment, facesFromAbove))
          context.addIssue(usableIssue(['edges', i], 'Walls must lie under the Ceiling along their whole length'))
    },
    whenUsableAt('footprint', 'edges', 'ceiling')
  )
  .superRefine(
    ({ footprint, edges, ceiling, openings }, context) => {
      const isUsable = (path: PropertyKey[]) => !context.issues.some(issue => isUnusableAt(issue, path))
      const isListUsable = (field: PropertyKey) => !context.issues.some(issue => isUnusableList(issue, field))
      for (const [i, opening] of openings.entries()) {
        if (!isUsable(['openings', i])) continue
        const message =
          'face' in opening
            ? isListUsable('ceiling') && roofWindowIssue(opening, ceiling, isUsable(['ceiling', opening.face]))
            : isUsable(['footprint']) &&
              isUsable(['edges']) &&
              wallOpeningIssue(opening, footprint, edges, isUsable(['ceiling']) ? ceiling : undefined)
        if (message) context.addIssue(usableIssue(['openings', i], message))
      }
    },
    // Each Opening is checked unless it or a value it reads is unusable, so only a problem with the list skips them all.
    { when: ({ issues }: z.core.ParsePayload) => !issues.some(issue => isUnusableList(issue, 'openings')) }
  )
  .superRefine(
    ({ footprint, ceiling, fixtures }, context) => {
      const isUsable = (path: PropertyKey[]) => !context.issues.some(issue => isUnusableAt(issue, path))
      for (const [i, fixture] of fixtures.entries()) {
        const message =
          isUsable(['fixtures', i]) && fixtureIssue(fixture, footprint, isUsable(['ceiling']) ? ceiling : undefined)
        if (message) context.addIssue(usableIssue(['fixtures', i], message))
      }
    },
    // Each Fixture is checked unless it is unusable, so only a problem with the list or the Footprint skips them all.
    {
      when: ({ issues }: z.core.ParsePayload) =>
        !issues.some(issue => isUnusableList(issue, 'fixtures') || isUnusableAt(issue, ['footprint']))
    }
  )

export const roomSchema = geometrySchema.safeExtend({
  id: z.uuid().optional(),
  storeyId: z.uuid(),
  name: z.string().min(1)
})

export type Room = z.infer<typeof roomSchema>
export type RoomGeometry = z.infer<typeof geometrySchema>
