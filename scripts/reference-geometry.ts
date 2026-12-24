/**
 * Plane and face geometry the brute-force references share, written apart from the geometry library so each reference
 * applies its criterion directly rather than through the code it checks.
 */

export type Point = [number, number]
export type Point3 = [number, number, number]

export const toPoint = ([x, y]: Point3 | Point): Point => [x, y]

/** The mean of the points. */
export const centreOf = (points: Point[]): Point => {
  const [sumX, sumY] = points.reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0])
  return [sumX / points.length, sumY / points.length]
}

/** Which way the polygon's edge with the index runs, 1 long. */
export const directionOf = (polygon: Point[], edge: number): Point => {
  const [ax, ay] = polygon[edge] ?? [0, 0]
  const [bx, by] = polygon[(edge + 1) % polygon.length] ?? [0, 0]
  const length = Math.hypot(bx - ax, by - ay)
  return [(bx - ax) / length, (by - ay) / length]
}

const distanceToSegment = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): number => {
  const [dx, dy] = [bx - ax, by - ay]
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** By the even-odd rule, so a face may run either way; for a face that does not cross itself it agrees with any other rule. */
export const isInside = ([px, py]: Point, polygon: Point[]): boolean =>
  polygon.reduce((inside, [xi, yi], i) => {
    const [xj, yj] = polygon.at(i - 1) ?? [xi, yi]
    return yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi ? !inside : inside
  }, false)

/** The distance from the point to the nearest point on the polygon's boundary, inside the polygon or outside it. */
export const distanceToBoundary = (point: Point, polygon: Point[]): number =>
  Math.min(...polygon.map((a, i) => distanceToSegment(point, a, polygon[(i + 1) % polygon.length] ?? a)))

export const distanceToRegion = (point: Point, polygon: Point[]): number =>
  isInside(point, polygon) ? 0 : distanceToBoundary(point, polygon)

/** The face's plane by Newell's method through its corners' mean, as ADR 0001's faces are planar within the Tolerance. */
export const planeOf = (face: Point3[]): ((point: Point) => number) => {
  const [nx, ny, nz] = face.reduce<Point3>(
    ([sx, sy, sz], [x, y, z], i) => {
      const [nextX, nextY, nextZ] = face[(i + 1) % face.length] ?? [x, y, z]
      return [sx + (y - nextY) * (z + nextZ), sy + (z - nextZ) * (x + nextX), sz + (x - nextX) * (y + nextY)]
    },
    [0, 0, 0]
  )
  const [cx, cy, cz] = face
    .reduce<Point3>(([sx, sy, sz], [x, y, z]) => [sx + x, sy + y, sz + z], [0, 0, 0])
    .map(sum => sum / face.length)
  if (nz === 0) return () => cz ?? 0
  return ([x, y]) => (cz ?? 0) - (nx * (x - (cx ?? 0)) + ny * (y - (cy ?? 0))) / nz
}

/** The height of the highest of the faces counting over a point, infinite where none does. */
const highestOf = (
  faces: Point3[][],
  isCounting: (point: Point, region: Point[]) => boolean
): ((point: Point) => number) => {
  const planes = faces.map(face => ({ region: face.map(toPoint), heightAt: planeOf(face) }))
  return point => {
    const heights = planes.filter(({ region }) => isCounting(point, region)).map(({ heightAt }) => heightAt(point))
    return heights.length > 0 ? Math.max(...heights) : Infinity
  }
}

/** The height of the highest Ceiling face covering a point, infinite where it is open to the sky. */
export const ceilingOver = (faces: Point3[][]): ((point: Point) => number) => highestOf(faces, isInside)

/**
 * The height of the Ceiling over a point as No overlap counts it (ADR 0001): of the highest face covering the point or,
 * where none does, of the highest within the Tolerance of it, infinite where there is none either. Its reach stays the
 * Tolerance while a reference probes either side of the boundary, as a wider one would hide a fault in it as lying there.
 */
export const countedCeilingOver = (faces: Point3[][]): ((point: Point) => number) => {
  const coveredHeightAt = ceilingOver(faces)
  const nearHeightAt = highestOf(faces, (point, region) => distanceToBoundary(point, region) <= 5)
  return point => {
    const height = coveredHeightAt(point)
    return Number.isFinite(height) ? height : nearHeightAt(point)
  }
}
