/**
 * Plane geometry with a tolerance: points, polygons and the regions they enclose, seen from above, and faces in space
 * given by their corners with a height. Every test lets measurements be off by the tolerance it takes.
 */
import {
  areaD,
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
  type Point64,
  pointInPolygonD,
  PointInPolygonResult,
  union
} from 'clipper2-ts'

export type Point = [number, number]
/** A point with its height. */
export type Point3 = [number, number, number]
export type Segment = [Point, Point]
type Vector = [number, number, number]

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

const toPathD = (polygon: Point[]): PathD => polygon.map(([x, y]) => ({ x, y }))

/** The polygon's area, positive when it runs counterclockwise and negative when it runs clockwise. */
export const signedArea = (polygon: Point[]): number => areaD(toPathD(polygon))

const distanceToSegment = ([x, y]: Point, [[ax, ay], [bx, by]]: Segment): number => {
  const [dx, dy] = [bx - ax, by - ay]
  // A segment of no length leaves the fraction at its start.
  const fraction = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0), 1)
  return Math.hypot(ax + fraction * dx - x, ay + fraction * dy - y)
}

/** The distance from the point to the region the polygon encloses: 0 inside it or on its boundary. */
export const distanceToRegion = (point: Point, polygon: Point[]): number =>
  pointInPolygonD({ x: point[0], y: point[1] }, toPathD(polygon)) === PointInPolygonResult.IsOutside
    ? Math.min(...segmentsOf(polygon).map(segment => distanceToSegment(point, segment)))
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

/** Points in space seen from above. */
export const seenFromAbove = (points: Point3[]): Point[] => points.map(([x, y]): Point => [x, y])

/** Offsets round to whole units, so coordinates are doubled to shrink a region by half the tolerance. */
const toDoubledPath = (points: Point[]): Path64 =>
  points.map(([x, y]) => ({ x: Math.round(x * 2), y: Math.round(y * 2) }))

/**
 * The paths' region grown by the tolerance, on doubled coordinates. An offset takes the winding of a
 * group of paths from one of them and shrinks the paths wound the other way, so the union first winds
 * every region the same way.
 */
const growBy = (paths: Paths64, tolerance: number): Paths64 =>
  inflatePaths(union(paths, FillRule.NonZero), 2 * tolerance, JoinType.Round, EndType.Polygon)

/** Whether a circle wider than the tolerance fits inside the region. */
const isThick = (region: Paths64, tolerance: number): boolean =>
  inflatePaths(region, -tolerance, JoinType.Round, EndType.Polygon).length > 0

/** Minimum size: whether the polygon encloses a region thicker than the tolerance, wound either way. */
export const hasEnclosedArea = (polygon: Point[], tolerance: number): boolean =>
  isThick(union([toDoubledPath(polygon)], FillRule.NonZero), tolerance)

/** No overlap: whether the polygon runs counterclockwise, winding positively around a region thicker than the tolerance. */
export const isCounterclockwise = (polygon: Point[], tolerance: number): boolean =>
  isThick(union([toDoubledPath(polygon)], FillRule.Positive), tolerance)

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
  const path = toDoubledPath(polygon)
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
  isThick(intersect([toDoubledPath(polygon)], others.map(toDoubledPath), FillRule.NonZero), tolerance)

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
export const isPlanar = (face: Point3[], tolerance: number): boolean => {
  const directions = face.flatMap((a, i) => face.slice(i + 1).map(b => minus(b, a)))
  return directions.some((u, i) =>
    directions.slice(i + 1).some(v => {
      const normal = cross(u, v)
      const heights = face.map(corner => dot(normal, corner) / Math.hypot(...normal))
      return Math.max(...heights) - Math.min(...heights) <= 2 * tolerance
    })
  )
}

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
 * The points' boundary on doubled coordinates, checked as well as their area, as points enclosing no area have none
 * to check. Two points are a line, left open: running back along it would leave a stray point where it turns on a
 * region's edge.
 */
const toDoubledBoundary = (points: Point[]): Path64 => {
  const path = toDoubledPath(points)
  return points.length > 2 ? [...path, ...path.slice(0, 1)] : path
}

/** Lies inside or fits: whether no point of the points lies more than the tolerance outside the regions. */
export const isInside = (points: Point[], regions: Point[][], tolerance: number): boolean => {
  const regionsWithTolerance = growBy(regions.map(toDoubledPath), tolerance)
  return (
    difference([toDoubledPath(points)], regionsWithTolerance, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Difference, toDoubledBoundary(points), regionsWithTolerance).length === 0
  )
}

/**
 * The face's normal by Newell's method, which holds for a polygon with a reflex corner and one off its plane by a
 * little. It points to the side the corners run counterclockwise seen from.
 */
export const normalOf = (face: Point3[]): Point3 =>
  face.reduce<Vector>(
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

/** The height of the face above a point seen from above, on the plane Newell's method fits through its corners. */
export const heightOnFace = (face: Point3[]): ((point: Point) => number) => {
  const [nx, ny, nz] = normalOf(face)
  const [cx, cy, cz] = face
    .reduce<Vector>(([sumX, sumY, sumZ], [x, y, height]) => [sumX + x, sumY + y, sumZ + height], [0, 0, 0])
    .map(sum => sum / face.length)
  return ([x, y]: Point): number => cz - (nx * (x - cx) + ny * (y - cy)) / nz
}

/**
 * The part of the face's doubled region where its plane lies no more than the tolerance below the height: the region
 * clipped by its bounding box cut along the plane's contour line at that height.
 */
const whereFaceReaches = (face: Point3[], region: Paths64, height: number, tolerance: number): Paths64 => {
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
 * Lies inside or fits: whether no point of the area the points enclose, or of the line two points form, lies more
 * than the tolerance above the faces at the given height. Each face counts over its region grown by the tolerance, as
 * ADR 0001 sets out, so the points must not touch the part of those regions that no face reaches. A point under no
 * face is left to other checks.
 */
export const isBelowFaces = (points: Point[], height: number, faces: Point3[][], tolerance: number): boolean => {
  const regions = faces.map(face => ({ face, region: growBy([toDoubledPath(seenFromAbove(face))], tolerance) }))
  const tooLow = difference(
    regions.flatMap(({ region }) => region),
    regions.flatMap(({ face, region }) => whereFaceReaches(face, region, height, tolerance)),
    FillRule.NonZero
  )
  return (
    intersect([toDoubledPath(points)], tooLow, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Intersection, toDoubledBoundary(points), tooLow).length === 0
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
