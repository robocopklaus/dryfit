import {
  heightOnFace,
  heightsAlong,
  liftedOntoFaces,
  type Point,
  type Point3,
  pointAlong,
  type Segment,
  seenFromAbove,
  segmentLength,
  segmentsOf,
  sharedBorders,
  signedArea,
  stretchWithin
} from '../lib/geometry/index.ts'
import type { Fixture } from './fixture.ts'
import { bottomOf, topOf, type WallOpening } from './opening.ts'
import type { Room } from './room.ts'
import { tolerance } from './tolerance.ts'

/** A surface of a Room, or the ground at a Home's Ground level, as a viewer sees it. */
export interface Surface {
  /** The Glossary term the surface shows. */
  term: 'floor' | 'wall' | 'ceiling' | 'fixture' | 'railing' | 'groundLevel'
  /** The colour of the surface's Finish, if it has one. */
  colour?: string
  /**
   * Corners in millimetres, x and y as in the Footprint, z up from the Floor or, in the Home's frame, from the Home's
   * reference level, counterclockwise seen from inside the Room, or the ground from above.
   */
  corners: Point3[]
  /**
   * The Openings in the surface as measured, or the Footprints cut out of the ground, each running the other way round
   * from the corners.
   */
  holes: Point3[][]
}

/**
 * Where two Ceiling faces meet at different heights, the vertical surfaces closing the step between them: from the
 * lower face's border up to the higher face's, wherever the heights there differ by more than the Tolerance.
 */
const stepsBetween = (face: Point3[], other: Point3[]): Surface[] => {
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
      return [{ term: 'ceiling', corners: isFaceLeft !== isOtherHigher ? corners : corners.toReversed(), holes: [] }]
    })
  })
}

/**
 * The hole an Opening leaves in the Wall above the edge, its top sloping where a Window's does, running the other way
 * round from the Wall's corners.
 */
const holeIn = (edge: Segment, opening: WallOpening): Point3[] => {
  const [near, far] = topOf(opening, edge)
  const bottom = bottomOf(opening)
  return [[near[0], near[1], bottom], [far[0], far[1], bottom], far, near]
}

/**
 * A Fixture as a prism over its outline, each surface facing out of it: from the Floor or, for a Beam, from its lower
 * edge up to the Ceiling, whose heights its sides' top edges and its top take as a Wall's top edge does, or for a Plinth
 * from the Floor up to its upper edge, with a flat top. In a Room without Ceiling faces it is its outline on the Floor.
 */
const fixtureSurfaces = (fixture: Fixture, ceiling: Point3[][]): Surface[] => {
  const { outline } = fixture
  const outlineAt = (height: number): Point3[] => outline.map(([x, y]): Point3 => [x, y, height])
  // The outline may run either way, as no criterion orders it, so its signed area tells which side is out.
  const outward = (corners: Point3[]): Point3[] => (signedArea(outline) > 0 ? corners : corners.toReversed())
  if (ceiling.length === 0) return [{ term: 'fixture', corners: outward(outlineAt(0)), holes: [] }]
  const bottom = fixture.kind === 'beam' ? fixture.lowerEdge : 0
  /** The top edge of the side above the edge, from its end back to its start. */
  const topAlong = ([a, b]: Segment): Point3[] =>
    fixture.kind === 'plinth'
      ? [
          [...b, fixture.upperEdge],
          [...a, fixture.upperEdge]
        ]
      : heightsAlong([a, b], ceiling, tolerance).toReversed()
  const sides = segmentsOf(outline).flatMap((edge): Surface[] => {
    if (segmentLength(edge) === 0) return []
    const [a, b] = edge
    return [{ term: 'fixture', corners: outward([[...a, bottom], [...b, bottom], ...topAlong(edge)]), holes: [] }]
  })
  const tops =
    fixture.kind === 'plinth'
      ? [{ outline: outward(outlineAt(fixture.upperEdge)), holes: [] }]
      : liftedOntoFaces(outline, ceiling, tolerance)
  return [
    { term: 'fixture', corners: outward(outlineAt(bottom).toReversed()), holes: [] },
    ...sides,
    ...tops.map(({ outline: corners, holes }): Surface => ({ term: 'fixture', corners, holes }))
  ]
}

/**
 * The Floor, the Walls, the Railings and the Ceiling of a Room, its faces and the steps between them, and its Fixtures,
 * each with its front facing into the Room. A Wall reaches up to the Ceiling face nearest seen from above, extended
 * where the Tolerance lets the Wall run beyond the faces, and so does a Fixture; a face never reaches more than the
 * Tolerance above its highest corner or below its lowest. Each Opening is a hole in its Wall or its Ceiling face as
 * measured, so it may reach as far beyond the surface as the Tolerance lets it. A loaded Room is not validated again
 * (ADR 0002), so this reads any Room without throwing, though one today's criteria reject may look odd: an Opening
 * whose Wall or face is missing leaves no hole, and a Footprint edge of no length gets no Wall or Railing.
 */
export const surfacesOf = ({ footprint, floorFinish, edges, ceiling, openings, fixtures }: Room): Surface[] => {
  // Which side is inside follows from the Footprint's signed area, so a clockwise one still faces inward.
  const inward = (corners: Point3[]): Point3[] => (signedArea(footprint) > 0 ? corners : corners.toReversed())
  const walls = segmentsOf(footprint).flatMap((edge, i): Surface[] => {
    const [a, b] = edge
    const top = heightsAlong(edge, ceiling, tolerance)
    if (edges[i]?.kind !== 'wall' || segmentLength(edge) === 0 || top.length === 0) return []
    const holes = openings.flatMap(opening =>
      'face' in opening || opening.edge !== i ? [] : [inward(holeIn(edge, opening))]
    )
    return [{ term: 'wall', corners: inward([[...b, 0], [...a, 0], ...top]), holes }]
  })
  const railings = segmentsOf(footprint).flatMap(([a, b], i): Surface[] => {
    const edge = edges[i]
    if (edge?.kind !== 'open' || edge.railing === undefined || segmentLength([a, b]) === 0) return []
    const corners: Point3[] = [
      [...b, 0],
      [...a, 0],
      [...a, edge.railing],
      [...b, edge.railing]
    ]
    return [{ term: 'railing', corners: inward(corners), holes: [] }]
  })
  return [
    {
      term: 'floor',
      ...(floorFinish && { colour: floorFinish.colour }),
      corners: inward(footprint.map(([x, y]): Point3 => [x, y, 0])),
      holes: []
    },
    ...walls,
    ...railings,
    // A Ceiling face faces down, so it runs clockwise seen from above, and its holes counterclockwise.
    ...ceiling.map((corners, i): Surface => {
      const heightAt = heightOnFace(corners, tolerance)
      const holes = openings.flatMap((opening): Point3[][] => {
        if (!('face' in opening) || opening.face !== i) return []
        const hole = opening.corners.map((point): Point3 => [...point, heightAt(point)])
        return [signedArea(opening.corners) > 0 ? hole : hole.toReversed()]
      })
      return {
        term: 'ceiling',
        corners: signedArea(seenFromAbove(corners)) > 0 ? corners.toReversed() : corners,
        holes
      }
    }),
    ...ceiling.flatMap((face, i) => ceiling.slice(i + 1).flatMap(other => stepsBetween(face, other))),
    ...fixtures.flatMap(fixture => fixtureSurfaces(fixture, ceiling))
  ]
}
