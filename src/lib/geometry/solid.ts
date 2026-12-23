/** What stands under faces in space, for display: heights along a segment, regions lifted onto the faces and solids. */
import {
  ClipType,
  difference,
  EndType,
  FillRule,
  inflatePaths,
  intersect,
  JoinType,
  type Paths64,
  union
} from 'clipper2-ts'
import {
  clipPolygons,
  distanceToRegion,
  growBy,
  grownBy,
  isThick,
  type Point,
  pointAlong,
  type PolygonWithHoles,
  type Segment,
  segmentLength,
  segmentsOf,
  sharedBorders,
  signedArea,
  stretchWithin,
  toScaledPath,
  unitsPerCoordinate
} from './plane.ts'
import { heightOnFace, heightOnPlane, type Point3, seenFromAbove, splitAlong } from './space.ts'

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

/** The polygon with each point at the height over it. */
const lifted = (polygon: PolygonWithHoles, heightAt: (point: Point) => number): PolygonWithHoles<Point3> => {
  const lift = (ring: Point[]): Point3[] => ring.map((point): Point3 => [...point, heightAt(point)])
  return { outline: lift(polygon.outline), holes: polygon.holes.map(lift) }
}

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
  return parts.flatMap(({ part, face }) => (face ? [lifted(part, heightOnFace(face, tolerance))] : []))
}

/**
 * Where two faces meet at different heights, the upright faces closing the step between them: from the lower face's
 * border up to the higher face's, wherever the heights there differ by more than the tolerance, each facing the higher
 * face's side.
 */
export const stepsBetween = (face: Point3[], other: Point3[], tolerance: number): Point3[][] => {
  const [heightOfFace, heightOfOther] = [heightOnFace(face, tolerance), heightOnFace(other, tolerance)]
  // The face lies to the left of its border where it runs counterclockwise seen from above.
  const isFaceLeft = signedArea(seenFromAbove(face)) > 0
  // How far the other face lies above this one.
  const riseAt = (point: Point): number => heightOfOther(point) - heightOfFace(point)
  return sharedBorders(seenFromAbove(face), seenFromAbove(other), tolerance).flatMap(border => {
    const [start, end] = border
    const [riseAtStart, riseAtEnd] = [riseAt(start), riseAt(end)]
    const pointAt = (fraction: number): Point => pointAlong(border, fraction * segmentLength(border))
    const stretches = [
      { isOtherHigher: true, stretch: stretchWithin(riseAtStart, riseAtEnd, tolerance, Infinity) },
      { isOtherHigher: false, stretch: stretchWithin(riseAtStart, riseAtEnd, -Infinity, -tolerance) }
    ]
    return stretches.flatMap(({ isOtherHigher, stretch }): Point3[][] => {
      if (!stretch) return []
      const [lower, higher] = isOtherHigher ? [heightOfFace, heightOfOther] : [heightOfOther, heightOfFace]
      const [from, to] = [pointAt(stretch[0]), pointAt(stretch[1])]
      const corners: Point3[] = [
        [...to, lower(to)],
        [...from, lower(from)],
        [...from, higher(from)],
        [...to, higher(to)]
      ]
      // These corners face left of the border; the step faces the higher face's side.
      return [isFaceLeft !== isOtherHigher ? corners : corners.toReversed()]
    })
  })
}

/**
 * The upright sides over the polygon's edges, from the bottom up to the faces, whose heights their top edges take as
 * `heightsAlong` gives them, each facing right of its edge. An edge of no length has none.
 */
export const sidesUnder = (polygon: Point[], bottom: number, faces: Point3[][], tolerance: number): Point3[][] =>
  segmentsOf(polygon).flatMap((edge): Point3[][] => {
    if (segmentLength(edge) === 0) return []
    const [a, b] = edge
    return [[[...a, bottom], [...b, bottom], ...heightsAlong(edge, faces, tolerance).toReversed()]]
  })

/** How thick a sliver that rounding leaves may be, and how far it may move a height on a face. */
const rounding = 0.05

/** How many times the distance a sharp corner may move, so one down to about 6° stays sharp. */
const miterLimit = 20

/**
 * The scaled region shrunk and grown again, so what rounding leaves along a slanted edge vanishes, also a spike that
 * hangs on a larger part. The union first joins a hole that touches the outline to it: an offset may take such a hole
 * for a region of its own and drop it.
 */
const withoutSlivers = (region: Paths64): Paths64 =>
  [-rounding / 2, rounding / 2].reduce(
    (paths, distance) =>
      inflatePaths(paths, unitsPerCoordinate * distance, JoinType.Miter, EndType.Polygon, miterLimit),
    union(region, FillRule.NonZero)
  )

/** The scaled region's polygons, but those no thicker than the tolerance. */
const thickPolygonsOf = (region: Paths64, tolerance: number): PolygonWithHoles[] =>
  clipPolygons(
    ClipType.Union,
    withoutSlivers(region).map(path => path.map(({ x, y }): Point => [x / unitsPerCoordinate, y / unitsPerCoordinate])),
    []
  ).filter(polygon => isThick(pathsOf([polygon]).map(toScaledPath), tolerance))

/** How a solid's faces split the region it covers seen from above. */
interface Cut {
  /** Where the faces leave some of it. */
  bases: PolygonWithHoles[]
  /** Its top over them: on each face where it cuts the solid, and level at the solid's top elsewhere. */
  tops: PolygonWithHoles<Point3>[]
}

/**
 * How the faces cut the upright solid over the outline from the bottom up to the top. Each face counts over its region
 * and, where no other lies, up to the tolerance beyond, so a gap within the tolerance leaves no sliver standing up;
 * where none counts, nothing is cut.
 */
const cutBy = (outline: Point[], bottom: number, top: number, faces: Point3[][], tolerance: number): Cut => {
  const regions = faces.map(face => [toScaledPath(seenFromAbove(face))])
  const whole = [toScaledPath(outline)]
  // What no face before counts over, what the faces leave nothing of, and what they leave uncut.
  let [open, gone, level]: Paths64[] = [whole, [], whole]
  const slopes: PolygonWithHoles<Point3>[] = []
  for (const [i, face] of faces.entries()) {
    const under = difference(
      intersect(open, growBy(regions[i] ?? [], tolerance, JoinType.Miter), FillRule.NonZero),
      regions.slice(i + 1).flat(),
      FillRule.NonZero
    )
    if (under.length === 0) continue
    open = difference(open, under, FillRule.NonZero)
    const heightAt = heightOnPlane(face)
    const { belowZero: cut } = splitAlong(under, point => heightAt(point) - top)
    if (cut.length === 0) continue
    level = difference(level, cut, FillRule.NonZero)
    const { atLeastZero: kept, belowZero: lost } = splitAlong(cut, point => heightAt(point) - bottom)
    gone = [...gone, ...lost]
    const heightOnSlope = heightOnFace(face, tolerance)
    slopes.push(
      ...thickPolygonsOf(kept, 0).map(polygon =>
        lifted(polygon, point => Math.min(Math.max(heightOnSlope(point), bottom), top))
      )
    )
  }
  return {
    bases: thickPolygonsOf(difference(whole, gone, FillRule.NonZero), tolerance),
    tops: [...slopes, ...thickPolygonsOf(level, tolerance).map(polygon => lifted(polygon, () => top))]
  }
}

/**
 * The faces of what is left of the upright solid over the outline, which runs counterclockwise, from the bottom up to
 * the top once the faces above cut it: its underside, its sides, its top and the steps in it where two faces meet at
 * different heights or one ends. Each runs counterclockwise seen from outside, its holes the other way. Empty where the
 * faces leave nothing.
 */
export const solidUnder = (
  outline: Point[],
  bottom: number,
  top: number,
  faces: Point3[][],
  tolerance: number
): PolygonWithHoles<Point3>[] => {
  const { bases, tops } = cutBy(outline, bottom, top, faces, tolerance)
  // The tops lie side by side to within rounding, so the sides and the steps close every step between them.
  const topOutlines = tops.map(({ outline: corners }) => corners)
  const undersideOf = (ring: Point[]): Point3[] => ring.map(([x, y]): Point3 => [x, y, bottom]).toReversed()
  const upright = [
    // Along the line where a face crosses the bottom, a side has no height.
    ...pathsOf(bases)
      .flatMap(ring => sidesUnder(ring, bottom, topOutlines, rounding))
      .filter(corners => corners.some(([, , height]) => height - bottom > rounding)),
    // A top fills the hole in another, or lies beside it.
    ...topOutlines
      .flatMap((corners, i) =>
        tops
          .flatMap(({ outline: other, holes }, j) => [...(j > i ? [other] : []), ...(j === i ? [] : holes)])
          .flatMap(border => stepsBetween(corners, border, rounding))
      )
      // They face the higher top's side, which here is the inside.
      .map(corners => corners.toReversed())
  ]
  return [
    ...bases.map(base => ({ outline: undersideOf(base.outline), holes: base.holes.map(undersideOf) })),
    ...upright.map(corners => ({ outline: corners, holes: [] })),
    ...tops
  ]
}
