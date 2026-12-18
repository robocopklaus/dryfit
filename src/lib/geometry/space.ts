/** Faces in space, given by their corners with a height. */
import {
  ClipType,
  difference,
  FillRule,
  getBounds,
  intersect,
  type Path64,
  type Paths64,
  type Point64,
  union
} from 'clipper2-ts'
import {
  clipLine,
  clipPolygons,
  distanceToRegion,
  growBy,
  grownBy,
  type Point,
  type PolygonWithHoles,
  type Segment,
  isThick,
  segmentsOf,
  toScaledBoundary,
  toScaledPath,
  unitsPerCoordinate
} from './plane.ts'

/** A point with its height. */
export type Point3 = [number, number, number]
type Vector = [number, number, number]

/** Points in space seen from above. */
export const seenFromAbove = (points: Point3[]): Point[] => points.map(([x, y]): Point => [x, y])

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

/**
 * The height of the plane Newell's method fits through the face's corners above a point seen from above, extended
 * without bound; the mean height of its corners if its signed area seen from above is zero, as when it encloses no
 * area, since that plane is then upright or undefined.
 */
const heightOnPlane = (face: Point3[]): ((point: Point) => number) => {
  const [nx, ny, nz] = normalOf(face)
  const [cx, cy, cz] = face
    .reduce<Vector>(([sumX, sumY, sumZ], [x, y, height]) => [sumX + x, sumY + y, sumZ + height], [0, 0, 0])
    .map(sum => sum / face.length)
  if (nz === 0) return () => cz
  return ([x, y]: Point): number => cz - (nx * (x - cx) + ny * (y - cy)) / nz
}

/**
 * The height of the face above a point seen from above, on its plane but never more than the tolerance above its
 * highest corner or below its lowest, so a nearly upright plane stays near the face however far from it the point lies.
 */
export const heightOnFace = (face: Point3[], tolerance: number): ((point: Point) => number) => {
  const plane = heightOnPlane(face)
  const heights = face.map(([, , height]) => height)
  const [lowest, highest] = [Math.min(...heights) - tolerance, Math.max(...heights) + tolerance]
  return point => Math.min(Math.max(plane(point), lowest), highest)
}

/** The face nearest the point seen from above, if there is any. */
const nearestFace = (point: Point, faces: Point3[][]): Point3[] | undefined => {
  const distances = faces.map(face => distanceToRegion(point, seenFromAbove(face)))
  return faces[distances.indexOf(Math.min(...distances))]
}

/**
 * The faces' heights above the segment seen from above, as points running along it: on the face nearest seen from
 * above, extended where the segment runs under no face. The points bend where the nearest face changes, and step
 * vertically there where the faces' heights differ by more than the tolerance; within it they take the higher one.
 * Empty without faces.
 */
export const heightsAlong = (segment: Segment, faces: Point3[][], tolerance: number): Point3[] => {
  const [[ax, ay], [bx, by]] = segment
  const [dx, dy] = [bx - ax, by - ay]
  const regions = faces.map(seenFromAbove)
  // Where the nearest face may change, as fractions of the segment: where a region's corner lies alongside it or its
  // border crosses it.
  const fractions = regions.flatMap(region => [
    ...region.map(([x, y]) => ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
    ...segmentsOf(region).flatMap(([[cx, cy], [ex, ey]]) => {
      const across = dx * (ey - cy) - dy * (ex - cx)
      const alongOther = ((cx - ax) * dy - (cy - ay) * dx) / across
      return alongOther >= 0 && alongOther <= 1 ? [((cx - ax) * (ey - cy) - (cy - ay) * (ex - cx)) / across] : []
    })
  ])
  const breaks = [...new Set([0, ...fractions.filter(fraction => fraction > 0 && fraction < 1), 1])].toSorted(
    (first, second) => first - second
  )
  const pointAt = (fraction: number): Point => [ax + fraction * dx, ay + fraction * dy]
  // The face nearest the middle of each stretch between breaks, so a stretch under no face takes the nearest one.
  const stretches = breaks.slice(1).map((end, i) => {
    const start = breaks[i] ?? 0
    return { start, end, face: nearestFace(pointAt((start + end) / 2), faces) }
  })
  return stretches
    .flatMap(({ start, end, face }, i) => {
      if (!face) return []
      // Stretches under the same face run straight on.
      const ends = [
        ...(face === stretches[i - 1]?.face ? [] : [start]),
        ...(face === stretches[i + 1]?.face ? [] : [end])
      ]
      return ends.map((fraction): Point3 => [...pointAt(fraction), heightOnFace(face, tolerance)(pointAt(fraction))])
    })
    .reduce<Point3[]>((points, point) => {
      const previous = points.at(-1)
      const [x, y, height] = point
      if (!previous || previous[0] !== x || previous[1] !== y || Math.abs(height - previous[2]) > tolerance)
        return [...points, point]
      // The higher height wins, so the points never run below the nearest face.
      return [...points.slice(0, -1), [x, y, Math.max(height, previous[2])]]
    }, [])
}

/** A part of a region and the face it is lifted onto. */
interface FacePart {
  part: PolygonWithHoles
  face: Point3[] | undefined
}

/** The polygons and holes of the parts, wound so that a fill by non-zero winding keeps the holes empty. */
const pathsOf = (parts: PolygonWithHoles[]): Point[][] => parts.flatMap(({ outline, holes }) => [outline, ...holes])

/**
 * The region the polygon encloses split by the faces seen from above, each part lifted onto its face, extended: the
 * face it lies under, else one it lies within the tolerance of, as for the heights along a segment, else the one
 * nearest its corners' mean. Each outline runs counterclockwise seen from above and each hole clockwise. Empty without
 * faces.
 */
export const liftedOntoFaces = (polygon: Point[], faces: Point3[][], tolerance: number): PolygonWithHoles<Point3>[] => {
  // Each face in turn claims what lies under it, then what lies within the tolerance of it and is still unclaimed.
  const claims = [
    ...faces.map(face => ({ face, area: [seenFromAbove(face)] })),
    ...faces.map(face => ({ face, area: grownBy(seenFromAbove(face), tolerance) }))
  ]
  const parts: FacePart[] = []
  let unclaimed: PolygonWithHoles[] = [{ outline: polygon, holes: [] }]
  for (const { face, area } of claims) {
    parts.push(...clipPolygons(ClipType.Intersection, pathsOf(unclaimed), area).map(part => ({ part, face })))
    unclaimed = clipPolygons(ClipType.Difference, pathsOf(unclaimed), area)
  }
  for (const part of unclaimed) {
    const [sumX, sumY] = part.outline.reduce<Point>(([x, y], [cornerX, cornerY]) => [x + cornerX, y + cornerY], [0, 0])
    parts.push({ part, face: nearestFace([sumX / part.outline.length, sumY / part.outline.length], faces) })
  }
  return parts.flatMap(({ part: { outline, holes }, face }) => {
    if (!face) return []
    const heightAt = heightOnFace(face, tolerance)
    const lift = (points: Point[]): Point3[] => points.map((point): Point3 => [...point, heightAt(point)])
    return [{ outline: lift(outline), holes: holes.map(lift) }]
  })
}

/** A scaled region split into the part a linear function is at least zero over and the part it is below zero. */
interface Split {
  atLeastZero: Paths64
  belowZero: Paths64
}

/**
 * The scaled region split along the line where the linear function of a point seen from above is zero: the region
 * clipped by each side of its bounding box cut along that line. Both sides share the rounded points of that line, so
 * no sliver lies between the two parts.
 */
const splitAlong = (region: Paths64, valueAt: (point: Point) => number): Split => {
  const value = ({ x, y }: Point64): number => valueAt([x / unitsPerCoordinate, y / unitsPerCoordinate])
  const { left, top, right, bottom } = getBounds(region.flat())
  const box: Path64 = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ]
  const side = (isAtLeastZero: boolean): Path64 =>
    box.flatMap((point, i) => {
      const next = box[(i + 1) % box.length] ?? point
      const [here, there] = [value(point), value(next)]
      const kept = here >= 0 === isAtLeastZero ? [point] : []
      if (here >= 0 === there >= 0) return kept
      const along = here / (here - there)
      const crossing = {
        x: Math.round(point.x + along * (next.x - point.x)),
        y: Math.round(point.y + along * (next.y - point.y))
      }
      return [...kept, crossing]
    })
  return {
    atLeastZero: intersect(region, [side(true)], FillRule.NonZero),
    belowZero: intersect(region, [side(false)], FillRule.NonZero)
  }
}

/**
 * The height of the line through two points above a point seen from above, extended without bound along the line and
 * level across it; the first point's height if the two coincide seen from above.
 */
const heightOnLine = ([[ax, ay, aHeight], [bx, by, bHeight]]: [Point3, Point3]): ((point: Point) => number) => {
  const [dx, dy] = [bx - ax, by - ay]
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return () => aHeight
  return ([x, y]: Point): number => aHeight + ((bHeight - aHeight) * ((x - ax) * dx + (y - ay) * dy)) / lengthSquared
}

/**
 * Lies inside or fits: whether no point of the area the points enclose, or of the line two points form, lies more
 * than the tolerance above the faces. The points lie in one plane, which for a line is level across it. Each face
 * counts over its region grown by the tolerance, as ADR 0001 sets out, so the points must not touch the part of those
 * regions that no face reaches. A point under no face is left to other checks.
 */
export const isBelowFaces = (points: Point3[], faces: Point3[][], tolerance: number): boolean => {
  const [first, second] = points
  const heightAt = first && second && points.length === 2 ? heightOnLine([first, second]) : heightOnPlane(points)
  const reaches = faces.map(face => {
    const faceHeightAt = heightOnPlane(face)
    return splitAlong(
      growBy([toScaledPath(seenFromAbove(face))], tolerance),
      point => faceHeightAt(point) + tolerance - heightAt(point)
    )
  })
  const tooLow = difference(
    reaches.flatMap(({ belowZero }) => belowZero),
    reaches.flatMap(({ atLeastZero }) => atLeastZero),
    FillRule.NonZero
  )
  const outline = seenFromAbove(points)
  return (
    intersect([toScaledPath(outline)], tooLow, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Intersection, toScaledBoundary(outline), tooLow).length === 0
  )
}

/**
 * No overlap: whether, within the outline, the part where the faces lie more than the tolerance above the height, or
 * that no face covers, overlaps the region by more than the tolerance. Each face counts over its own region seen from
 * above, on its plane.
 */
export const isReachingInto = (
  outline: Point[],
  faces: Point3[][],
  height: number,
  region: Point[],
  tolerance: number
): boolean => {
  const covers = faces.map(face => union([toScaledPath(seenFromAbove(face))], FillRule.NonZero))
  const above = faces.flatMap((face, i) => {
    const faceHeightAt = heightOnPlane(face)
    return splitAlong(covers[i] ?? [], point => faceHeightAt(point) - height - tolerance).atLeastZero
  })
  const outlinePath = [toScaledPath(outline)]
  const uncovered = difference(outlinePath, covers.flat(), FillRule.NonZero)
  const within = intersect(outlinePath, [toScaledPath(region)], FillRule.NonZero)
  return isThick(intersect([...above, ...uncovered], within, FillRule.NonZero), tolerance)
}
