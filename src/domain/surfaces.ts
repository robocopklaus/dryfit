import {
  heightOnFace,
  heightsAlong,
  type Point,
  type Point3,
  pointAlong,
  seenFromAbove,
  segmentLength,
  segmentsOf,
  sharedBorders,
  signedArea,
  stretchWithin
} from '../lib/geometry/index.ts'
import type { Room } from './room.ts'
import { tolerance } from './tolerance.ts'

/** A surface of a Room as a viewer sees it. */
export interface Surface {
  /** The Glossary term the surface shows. */
  term: 'floor' | 'wall' | 'ceiling'
  /** Corners in millimetres, x and y as in the Footprint, z up from the Floor, counterclockwise seen from inside the Room. */
  corners: Point3[]
}

/**
 * Where two Ceiling faces meet at different heights, the vertical surfaces closing the step between them: from the
 * lower face's border up to the higher face's, wherever the heights there differ by more than the Tolerance.
 */
const stepsBetween = (face: Point3[], other: Point3[]): Surface[] => {
  const [heightOfFace, heightOfOther] = [heightOnFace(face), heightOnFace(other)]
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
    return stretches.flatMap(({ isOtherHigher, stretch }): Surface[] => {
      if (!stretch) return []
      const [lower, higher] = isOtherHigher ? [heightOfFace, heightOfOther] : [heightOfOther, heightOfFace]
      const [from, to] = [pointAt(stretch[0]), pointAt(stretch[1])]
      const corners: Point3[] = [
        [...to, lower(to)],
        [...from, lower(from)],
        [...from, higher(from)],
        [...to, higher(to)]
      ]
      // These corners face left of the border; the step faces the higher face's side, where the Room lies beside it.
      return [{ term: 'ceiling', corners: isFaceLeft !== isOtherHigher ? corners : corners.toReversed() }]
    })
  })
}

/**
 * The Floor, the Walls and the Ceiling of a Room, its faces and the steps between them, each with its front facing
 * into the Room. A Wall reaches up to the Ceiling face nearest seen from above, extended where the Tolerance lets the
 * Wall run beyond the faces. A loaded Room is not validated again (ADR 0002), so this reads any Room without throwing,
 * though one today's criteria reject may look odd.
 */
export const surfacesOf = ({ footprint, edges, ceiling }: Room): Surface[] => {
  // Which side is inside follows from the Footprint's signed area, so a clockwise one still faces inward.
  const inward = (corners: Point3[]): Point3[] => (signedArea(footprint) > 0 ? corners : corners.toReversed())
  const walls = segmentsOf(footprint).flatMap((edge, i): Surface[] => {
    const [a, b] = edge
    const top = heightsAlong(edge, ceiling, tolerance)
    if (edges[i]?.kind !== 'wall' || top.length === 0) return []
    return [{ term: 'wall', corners: inward([[...b, 0], [...a, 0], ...top]) }]
  })
  return [
    { term: 'floor', corners: inward(footprint.map(([x, y]): Point3 => [x, y, 0])) },
    ...walls,
    // A Ceiling face faces down, so it runs clockwise seen from above.
    ...ceiling.map((corners): Surface => ({
      term: 'ceiling',
      corners: signedArea(seenFromAbove(corners)) > 0 ? corners.toReversed() : corners
    })),
    ...ceiling.flatMap((face, i) => ceiling.slice(i + 1).flatMap(other => stepsBetween(face, other)))
  ]
}
