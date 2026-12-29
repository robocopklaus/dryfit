/** Points, polygons and the regions they enclose, seen from above. */
import {
  areaD,
  booleanOpDWithPolyTree,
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
  type PathD,
  type Paths64,
  pointInPolygonD,
  PointInPolygonResult,
  type PolyPathD,
  PolyTreeD,
  union
} from 'clipper2-ts'

export type Point = [number, number]
export type Segment = [Point, Point]

/** The segments between neighbouring points of a polygon, the last one closing it. */
export const segmentsOf = (polygon: Point[]): Segment[] =>
  polygon.map((point, i) => [point, polygon[(i + 1) % polygon.length] ?? point])

export const segmentLength = ([[ax, ay], [bx, by]]: Segment): number => Math.hypot(bx - ax, by - ay)

/** The point at the given distance from the segment's start. */
export const pointAlong = (segment: Segment, distance: number): Point => {
  const [[ax, ay], [bx, by]] = segment
  const fraction = distance / segmentLength(segment)
  return [ax + (bx - ax) * fraction, ay + (by - ay) * fraction]
}

/** A point in the frame of a segment: how far along its line from its start, and how far to the right of it. */
export const inFrameOf =
  ([[ax, ay], [bx, by]]: Segment): ((point: Point) => Point) =>
  ([x, y]) => {
    const length = Math.hypot(bx - ax, by - ay)
    return [
      ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length,
      ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / length
    ]
  }

/** The point given in the frame of a segment, as `inFrameOf` gives it: how far along its line and how far to the right. */
export const fromFrameOf =
  ([[ax, ay], [bx, by]]: Segment): ((point: Point) => Point) =>
  ([along, right]) => {
    const length = Math.hypot(bx - ax, by - ay)
    const [ux, uy] = [(bx - ax) / length, (by - ay) / length]
    return [ax + ux * along + uy * right, ay + uy * along - ux * right]
  }

const toPathD = (polygon: Point[]): PathD => polygon.map(([x, y]) => ({ x, y }))

/** A polygon and the holes inside it. */
export interface PolygonWithHoles<TPoint = Point> {
  outline: TPoint[]
  holes: TPoint[][]
}

const toPoints = (path: PathD | null): Point[] => (path ?? []).map(({ x, y }): Point => [x, y])

const childrenOf = (node: PolyPathD): PolyPathD[] => Array.from({ length: node.count }, (_, i) => node.child(i))

/** The polygons below a node of a clipped tree, where outlines and holes alternate, so an outline in a hole is a polygon of its own. */
const polygonsBelow = (node: PolyPathD): PolygonWithHoles[] =>
  childrenOf(node).flatMap(outlineNode => [
    { outline: toPoints(outlineNode.poly), holes: childrenOf(outlineNode).map(holeNode => toPoints(holeNode.poly)) },
    ...childrenOf(outlineNode).flatMap(polygonsBelow)
  ])

const isFinitePolygon = (polygon: Point[]): boolean => polygon.flat().every(Number.isFinite)

/**
 * What a boolean operation on the regions the polygons enclose leaves, each outline running counterclockwise and each
 * hole clockwise.
 */
export const clipPolygons = (clipType: ClipType, subjects: Point[][], clips: Point[][]): PolygonWithHoles[] => {
  const tree = new PolyTreeD()
  booleanOpDWithPolyTree(clipType, subjects.map(toPathD), clips.map(toPathD), tree, FillRule.NonZero)
  return polygonsBelow(tree)
}

/**
 * What the polygon encloses once the holes are cut out: a hole reaching beyond the polygon becomes a notch, and one
 * cutting it apart leaves several polygons. A polygon or hole with a point that is not finite is left out.
 */
export const cutHoles = (polygon: Point[], holes: Point[][]): PolygonWithHoles[] =>
  isFinitePolygon(polygon) ? clipPolygons(ClipType.Difference, [polygon], holes.filter(isFinitePolygon)) : []

/** The polygon's area, positive when it runs counterclockwise and negative when it runs clockwise. */
export const signedArea = (polygon: Point[]): number => areaD(toPathD(polygon))

/**
 * The area the polygons cover within the region, counted once where they overlap. A polygon may run either way, as
 * one running against another would cancel their winding where they overlap; a hole runs clockwise, so its area
 * counts against its outline's.
 */
export const coveredArea = (region: Point[], polygons: Point[][]): number =>
  clipPolygons(
    ClipType.Intersection,
    polygons.map(polygon => (signedArea(polygon) < 0 ? polygon.toReversed() : polygon)),
    [region]
  )
    .flatMap(({ outline, holes }) => [outline, ...holes])
    .reduce((sum, polygon) => sum + signedArea(polygon), 0)

const distanceToSegment = ([x, y]: Point, [[ax, ay], [bx, by]]: Segment): number => {
  const [dx, dy] = [bx - ax, by - ay]
  // A segment of no length leaves the fraction at its start.
  const fraction = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0), 1)
  return Math.hypot(ax + fraction * dx - x, ay + fraction * dy - y)
}

/** The distance from the point to the nearest point on the polygon's boundary, inside the polygon or outside it. */
export const distanceToBoundary = (point: Point, polygon: Point[]): number =>
  Math.min(...segmentsOf(polygon).map(segment => distanceToSegment(point, segment)))

/** The distance from the point to the region the polygon encloses: 0 inside it or on its boundary. */
export const distanceToRegion = (point: Point, polygon: Point[]): number =>
  pointInPolygonD({ x: point[0], y: point[1] }, toPathD(polygon)) === PointInPolygonResult.IsOutside
    ? distanceToBoundary(point, polygon)
    : 0

/** The stretch of [0, 1] over which a value running linearly from `from` to `to` lies within the bounds, if any. */
export const stretchWithin = (from: number, to: number, low: number, high: number): [number, number] | undefined => {
  if (from === to) return from >= low && from <= high ? [0, 1] : undefined
  const [first, second] = [(low - from) / (to - from), (high - from) / (to - from)]
  const [start, end] = [Math.max(Math.min(first, second), 0), Math.min(Math.max(first, second), 1)]
  return start < end ? [start, end] : undefined
}

/** The part of the first segment within the tolerance of the second's line and alongside it, if longer than the tolerance. */
const sharedPart = (segment: Segment, other: Segment, tolerance: number): Segment[] => {
  const [[ax, ay], [bx, by]] = segment
  const [[cx, cy], [dx, dy]] = other
  const [length, otherLength] = [segmentLength(segment), segmentLength(other)]
  if (length === 0 || otherLength === 0) return []
  // Where the other segment's ends fall along the first, as fractions of it.
  const along = (x: number, y: number): number => ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length ** 2
  // How far a point lies to the left of the other segment's line.
  const across = (x: number, y: number): number => ((dx - cx) * (y - cy) - (dy - cy) * (x - cx)) / otherLength
  const [alongC, alongD] = [along(cx, cy), along(dx, dy)]
  const nearStretch = stretchWithin(across(ax, ay), across(bx, by), -tolerance, tolerance)
  if (!nearStretch) return []
  const [start, end] = [
    Math.max(Math.min(alongC, alongD), nearStretch[0]),
    Math.min(Math.max(alongC, alongD), nearStretch[1])
  ]
  return (end - start) * length > tolerance
    ? [[pointAlong(segment, start * length), pointAlong(segment, end * length)]]
    : []
}

/**
 * Where the borders of two polygons lie within the tolerance of each other for longer than the tolerance: the parts
 * of the first polygon's border, each running the way that border does.
 */
export const sharedBorders = (polygon: Point[], other: Point[], tolerance: number): Segment[] =>
  segmentsOf(polygon).flatMap(segment =>
    segmentsOf(other).flatMap(otherSegment => sharedPart(segment, otherSegment, tolerance))
  )

/**
 * How many whole units of a path a coordinate spans: offsets and clipping round to whole units, so a point moves by at
 * most half a thousandth of a coordinate's unit, well within any tolerance.
 */
export const unitsPerCoordinate = 1000

/** The points on scaled coordinates, rounded to whole units. */
export const toScaledPath = (points: Point[]): Path64 =>
  points.map(([x, y]) => ({ x: Math.round(x * unitsPerCoordinate), y: Math.round(y * unitsPerCoordinate) }))

/**
 * The paths' region grown by the tolerance, on scaled coordinates. An offset takes the winding of a
 * group of paths from one of them and shrinks the paths wound the other way, so the union first winds
 * every region the same way. Its corners are round, so no point lies farther than the tolerance from the region, or
 * sharp for display, as an arc would leave edges too short to count.
 */
export const growBy = (paths: Paths64, tolerance: number, join = JoinType.Round): Paths64 =>
  inflatePaths(union(paths, FillRule.NonZero), unitsPerCoordinate * tolerance, join, EndType.Polygon)

/** The region the polygon encloses grown by the tolerance, as polygons. */
export const grownBy = (polygon: Point[], tolerance: number): Point[][] =>
  growBy([toScaledPath(polygon)], tolerance).map(path =>
    path.map(({ x, y }): Point => [x / unitsPerCoordinate, y / unitsPerCoordinate])
  )

/** How far a region grows, in whole units, to close the hairline rounding leaves where two of its polygons touch. */
const hairlineReach = 2

/**
 * Whether a circle wider than the tolerance fits inside the region. Polygons that touch, or lie a hairline apart after
 * rounding, count as one: an offset shrinks each on its own, so each could vanish where together they are thick.
 */
export const isThick = (region: Paths64, tolerance: number): boolean => {
  const closed = union(inflatePaths(region, hairlineReach, JoinType.Miter, EndType.Polygon), FillRule.NonZero)
  const distance = (-unitsPerCoordinate / 2) * tolerance - hairlineReach
  return inflatePaths(closed, distance, JoinType.Round, EndType.Polygon).length > 0
}

/** Minimum size: whether the polygon encloses a region thicker than the tolerance, wound either way. */
export const hasEnclosedArea = (polygon: Point[], tolerance: number): boolean =>
  isThick(union([toScaledPath(polygon)], FillRule.NonZero), tolerance)

/** No overlap: whether the polygon runs counterclockwise, winding positively around a region thicker than the tolerance. */
export const isCounterclockwise = (polygon: Point[], tolerance: number): boolean =>
  isThick(union([toScaledPath(polygon)], FillRule.Positive), tolerance)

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

/** No overlap: whether every region the polygon winds around the wrong way or twice is at most as thick as the tolerance. */
const hasNoThickOverlap = (polygon: Point[], tolerance: number): boolean => {
  const path = toScaledPath(polygon)
  return (
    !isThick(union([path], FillRule.Negative), tolerance) &&
    !isThick(union([path, clockwiseFrame(path)], FillRule.Positive), tolerance)
  )
}

/** No overlap for a polygon that may run either way: wrong means against its prevailing direction. */
export const hasNoThickOverlapEitherWay = (polygon: Point[], tolerance: number): boolean =>
  hasNoThickOverlap(isCounterclockwise(polygon, tolerance) ? polygon : polygon.toReversed(), tolerance)

/** No overlap: whether the polygon overlaps the others by more than the tolerance. */
export const hasThickOverlapWith = (polygon: Point[], others: Point[][], tolerance: number): boolean =>
  isThick(intersect([toScaledPath(polygon)], others.map(toScaledPath), FillRule.NonZero), tolerance)

/** The parts of the scaled line inside the region, or outside it for a difference. */
export const clipLine = (clipType: ClipType, line: Path64, region: Paths64): Paths64 => {
  const clipper = new Clipper64()
  clipper.addOpenSubject([line])
  clipper.addClip(region)
  const parts: Paths64 = []
  clipper.execute(clipType, FillRule.NonZero, [], parts)
  return parts
}

/**
 * The points' boundary on scaled coordinates, checked as well as their area, as points enclosing no area have none
 * to check. Two points are a line, left open: running back along it would leave a stray point where it turns on a
 * region's edge.
 */
export const toScaledBoundary = (points: Point[]): Path64 => {
  const path = toScaledPath(points)
  return points.length > 2 ? [...path, ...path.slice(0, 1)] : path
}

/** Lies inside or fits: whether no point of the points lies more than the tolerance outside the regions. */
export const isInside = (points: Point[], regions: Point[][], tolerance: number): boolean => {
  const regionsWithTolerance = growBy(regions.map(toScaledPath), tolerance)
  return (
    difference([toScaledPath(points)], regionsWithTolerance, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Difference, toScaledBoundary(points), regionsWithTolerance).length === 0
  )
}

/**
 * Rectangle: whether every corner lies within the tolerance of a rectangle with its corners in the same order: the
 * one centred on the corners' mean whose diagonals keep their directions and take their mean length.
 */
export const isRectangle = (corners: Point[], tolerance: number): boolean => {
  const [sumX, sumY] = corners.reduce(([x, y], [cornerX, cornerY]) => [x + cornerX, y + cornerY], [0, 0])
  const [centreX, centreY] = [sumX / corners.length, sumY / corners.length]
  // Each diagonal runs from the opposite corner to the corner, so each one appears twice.
  const diagonals = corners.map((corner, i): Segment => [corners[(i + 2) % corners.length] ?? corner, corner])
  const halfDiagonal = diagonals.reduce((sum, diagonal) => sum + segmentLength(diagonal), 0) / diagonals.length / 2
  return diagonals.every(diagonal => {
    const [[fromX, fromY], [x, y]] = diagonal
    const scale = halfDiagonal / segmentLength(diagonal)
    return Math.hypot(centreX + (x - fromX) * scale - x, centreY + (y - fromY) * scale - y) <= tolerance
  })
}
