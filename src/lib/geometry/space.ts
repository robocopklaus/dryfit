/** Faces in space, given by their corners with a height. */
import {
  ClipType,
  difference,
  FillRule,
  getBounds,
  intersect,
  type Path64,
  type Paths64,
  type Point64
} from 'clipper2-ts'
import { clipLine, growBy, type Point, toDoubledBoundary, toDoubledPath } from './plane.ts'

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
