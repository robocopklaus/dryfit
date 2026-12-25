import {
  heightOnFace,
  heightsAlong,
  liftedOntoFaces,
  seenFromAbove,
  segmentLength,
  segmentsOf,
  sidesUnder,
  signedArea,
  stepsBetween,
  type Point3,
  type Segment
} from '../lib/geometry/index.ts'
import { type Finish, type LaidWith, wallFinishesOf } from './finish.ts'
import type { Fixture } from './fixture.ts'
import { bottomOf, topOf, type WallOpening } from './opening.ts'
import type { Room } from './room.ts'
import { tolerance } from './tolerance.ts'

/** The boards or tiles a surface is laid with, in place on it. */
export interface LaidInPlace extends LaidWith {
  /** The edge their rows start at, at its first corner, in the frame of the surface's corners. */
  edge: [Point3, Point3]
}

/** A surface of a Room, or the ground at a Home's Ground level, as a viewer sees it. */
export interface Surface {
  /** The Glossary term the surface shows. */
  term: 'floor' | 'wall' | 'ceiling' | 'fixture' | 'railing' | 'groundLevel'
  /** The colour of the surface's Finish, if it has one. */
  colour?: string
  /** What the surface is laid with, if its Finish says so. */
  laidWith?: LaidInPlace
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

/** The surfaces in the Finish's colour, or as they are without one. */
const finished = (surfaces: Surface[], finish: Finish | undefined): Surface[] =>
  finish ? surfaces.map(surface => ({ ...surface, colour: finish.colour })) : surfaces

/** What a Finish lays from the edge, nothing from one that is missing or of no length. */
const laidFrom = (edge: Segment | undefined, laidWith: LaidWith | undefined): Pick<Surface, 'laidWith'> => {
  if (!edge || segmentLength(edge) === 0 || !laidWith) return {}
  const { kind, length, width } = laidWith
  const [a, b] = edge
  const edgeOnFloor: LaidInPlace['edge'] = [
    [...a, 0],
    [...b, 0]
  ]
  return { laidWith: { kind, length, width, edge: edgeOnFloor } }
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
  const facesAbove = fixture.kind === 'plinth' ? [outlineAt(fixture.upperEdge)] : ceiling
  const tops =
    fixture.kind === 'plinth'
      ? [{ outline: outward(outlineAt(fixture.upperEdge)), holes: [] }]
      : liftedOntoFaces(outline, ceiling, tolerance)
  return [
    { term: 'fixture', corners: outward(outlineAt(bottom).toReversed()), holes: [] },
    ...sidesUnder(outline, bottom, facesAbove, tolerance).map((corners): Surface => ({
      term: 'fixture',
      corners: outward(corners),
      holes: []
    })),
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
 * whose Wall or face is missing leaves no hole, a Floor laid along an edge that is missing or of no length shows its
 * colour alone, and a Footprint edge of no length gets no Wall or Railing.
 */
export const surfacesOf = ({
  footprint,
  floorFinish,
  edges,
  wallFinish,
  ceiling,
  ceilingFinish,
  openings,
  fixtures
}: Room): Surface[] => {
  // Which side is inside follows from the Footprint's signed area, so a clockwise one still faces inward.
  const inward = (corners: Point3[]): Point3[] => (signedArea(footprint) > 0 ? corners : corners.toReversed())
  const wallFinishes = wallFinishesOf({ edges, wallFinish })
  const walls = segmentsOf(footprint).flatMap((edge, i): Surface[] => {
    const [a, b] = edge
    const top = heightsAlong(edge, ceiling, tolerance)
    if (edges[i]?.kind !== 'wall' || segmentLength(edge) === 0 || top.length === 0) return []
    const holes = openings.flatMap(opening =>
      'face' in opening || opening.edge !== i ? [] : [inward(holeIn(edge, opening))]
    )
    const finish = wallFinishes[i]
    const corners = inward([[...b, 0], [...a, 0], ...top])
    return finished([{ term: 'wall', corners, holes, ...laidFrom(edge, finish?.laidWith) }], finish)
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
  const laidOnFloor = floorFinish?.laidWith
  const floor: Surface = {
    term: 'floor',
    corners: inward(footprint.map(([x, y]): Point3 => [x, y, 0])),
    holes: [],
    ...(laidOnFloor && laidFrom(segmentsOf(footprint)[laidOnFloor.along], laidOnFloor))
  }
  const ceilingSurfaces = [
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
    ...ceiling.flatMap((face, i) =>
      ceiling
        .slice(i + 1)
        .flatMap(other =>
          stepsBetween(face, other, tolerance).map((corners): Surface => ({ term: 'ceiling', corners, holes: [] }))
        )
    )
  ]
  return [
    ...finished([floor], floorFinish),
    ...walls,
    ...railings,
    ...finished(ceilingSurfaces, ceilingFinish),
    ...fixtures.flatMap(fixture => finished(fixtureSurfaces(fixture, ceiling), fixture.finish))
  ]
}
