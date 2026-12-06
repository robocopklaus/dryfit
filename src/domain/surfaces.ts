import {
  distanceToRegion,
  heightOnFace,
  type Point,
  type Point3,
  seenFromAbove,
  segmentsOf,
  signedArea
} from '../lib/geometry.ts'
import type { Room } from './room.ts'

/** A surface of a Room as a viewer sees it. */
export interface Surface {
  /** The Glossary term the surface shows. */
  term: 'floor' | 'wall' | 'ceiling'
  /** Corners in millimetres, x and y as in the Footprint, z up from the Floor, counterclockwise seen from inside the Room. */
  corners: Point3[]
}

/**
 * The height of the Ceiling above the point, on the plane of the face nearest seen from above, extended, as the
 * Tolerance lets a Wall reach up to 5 mm beyond the faces. Undefined in a Room without Ceiling faces.
 */
const ceilingHeightAbove = (ceiling: Point3[][], point: Point): number | undefined => {
  const distances = ceiling.map(face => distanceToRegion(point, seenFromAbove(face)))
  const nearest = ceiling[distances.indexOf(Math.min(...distances))]
  return nearest && heightOnFace(nearest)(point)
}

/**
 * The Floor, the Walls and the Ceiling faces of a Room, each with its front facing into the Room. A loaded Room is not
 * validated again (ADR 0002), so this reads any Room without throwing, though one today's criteria reject may look odd.
 */
export const surfacesOf = ({ footprint, edges, ceiling }: Room): Surface[] => {
  // Which side is inside follows from the Footprint's signed area, so a clockwise one still faces inward.
  const inward = (corners: Point3[]): Point3[] => (signedArea(footprint) > 0 ? corners : corners.toReversed())
  // For now a Wall's top edge runs straight between the Ceiling heights above its corners.
  const walls = segmentsOf(footprint).flatMap(([a, b], i): Surface[] => {
    const [heightAtA, heightAtB] = [ceilingHeightAbove(ceiling, a), ceilingHeightAbove(ceiling, b)]
    if (edges[i]?.kind !== 'wall' || heightAtA === undefined || heightAtB === undefined) return []
    return [
      {
        term: 'wall',
        corners: inward([
          [...b, 0],
          [...a, 0],
          [...a, heightAtA],
          [...b, heightAtB]
        ])
      }
    ]
  })
  return [
    { term: 'floor', corners: inward(footprint.map(([x, y]): Point3 => [x, y, 0])) },
    ...walls,
    // A Ceiling face faces down, so it runs clockwise seen from above.
    ...ceiling.map((corners): Surface => ({
      term: 'ceiling',
      corners: signedArea(seenFromAbove(corners)) > 0 ? corners.toReversed() : corners
    }))
  ]
}
