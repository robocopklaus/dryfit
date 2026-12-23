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
import { clipLine, growBy, type Point, isThick, toScaledBoundary, toScaledPath, unitsPerCoordinate } from './plane.ts'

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
export const heightOnPlane = (face: Point3[]): ((point: Point) => number) => {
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
export const splitAlong = (region: Paths64, valueAt: (point: Point) => number): Split => {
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
 * Where the height lies more than the tolerance above the faces, on scaled coordinates. Each face counts over its region
 * grown by the tolerance, as ADR 0001 sets out, and a point under no face is left out.
 */
const tooLowUnder = (faces: Point3[][], heightAt: (point: Point) => number, tolerance: number): Paths64 => {
  const reaches = faces.map(face => {
    const faceHeightAt = heightOnPlane(face)
    return splitAlong(
      growBy([toScaledPath(seenFromAbove(face))], tolerance),
      point => faceHeightAt(point) + tolerance - heightAt(point)
    )
  })
  return difference(
    reaches.flatMap(({ belowZero }) => belowZero),
    reaches.flatMap(({ atLeastZero }) => atLeastZero),
    FillRule.NonZero
  )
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
  const tooLow = tooLowUnder(faces, heightAt, tolerance)
  const outline = seenFromAbove(points)
  return (
    intersect([toScaledPath(outline)], tooLow, FillRule.NonZero).length === 0 &&
    clipLine(ClipType.Intersection, toScaledBoundary(outline), tooLow).length === 0
  )
}

/**
 * Lies inside or fits, for a level outline that only has to fit somewhere: whether at some point over the region it lies
 * at most the tolerance above the faces, or under none.
 */
export const isBelowFacesSomewhere = (
  outline: Point[],
  faces: Point3[][],
  height: number,
  region: Point[],
  tolerance: number
): boolean => {
  const within = intersect([toScaledPath(outline)], [toScaledPath(region)], FillRule.NonZero)
  return (
    difference(
      within,
      tooLowUnder(faces, () => height, tolerance),
      FillRule.NonZero
    ).length > 0
  )
}

/**
 * No overlap: whether, within the outline, the part where the faces lie more than the tolerance above the height, or
 * that no face covers, overlaps the regions by more than the tolerance. Each face counts on its plane over its own region
 * seen from above and, where no other face lies, up to the tolerance beyond it, as ADR 0001 sets out: of two faces
 * reaching into the same gap, the higher one counts. Regions that overlap must run the same way.
 */
export const isReachingInto = (
  outline: Point[],
  faces: Point3[][],
  height: number,
  regions: Point[][],
  tolerance: number
): boolean => {
  const covers = faces.map(face => union([toScaledPath(seenFromAbove(face))], FillRule.NonZero))
  const parts = faces.map((face, i) => {
    const cover = covers[i] ?? []
    // Without what lies over the face itself, as two faces may overlap by up to the tolerance.
    const others = difference(covers.filter((_, j) => j !== i).flat(), cover, FillRule.NonZero)
    const counted = difference(growBy(cover, tolerance), others, FillRule.NonZero)
    const faceHeightAt = heightOnPlane(face)
    return splitAlong(counted, point => faceHeightAt(point) - height - tolerance)
  })
  // What is low is taken away instead of joining what is high to what is open: rounding leaves a hairline between two
  // such regions along a slanted border, which would split a thick one into two thin ones.
  const low = difference(
    parts.flatMap(({ belowZero }) => belowZero),
    parts.flatMap(({ atLeastZero }) => atLeastZero),
    FillRule.NonZero
  )
  const within = intersect([toScaledPath(outline)], regions.map(toScaledPath), FillRule.NonZero)
  return isThick(difference(within, low, FillRule.NonZero), tolerance)
}
