import { z } from 'zod'
import { indicesOfRepeatedNames, nameSchema } from './name.ts'
import {
  isBelowFaces,
  isInside,
  type Point3,
  type Segment,
  seenFromAbove,
  segmentLength,
  segmentsOf
} from '../lib/geometry/index.ts'
import { canUseFace, type CeilingCorner, ceilingSchema, hasThickOverlapWithEarlierFaces } from './ceiling.ts'
import { checkFixtureOutline, type Fixture, fixtureSchema } from './fixture.ts'
import { furnishingSchema, type SavedFurnishing } from './furnishing.ts'
import {
  canUseFootprint,
  type Corner,
  edgesSchema,
  type FootprintEdge,
  footprintSchema,
  hasEdgePerCorner
} from './footprint.ts'
import {
  hasEmptyLeaf,
  isEmptyWindow,
  isRoofWindowRectangle,
  openingSchema,
  type RoofWindow,
  topOf,
  type WallOpening
} from './opening.ts'
import { tolerance, unmeasured } from './tolerance.ts'

/**
 * Lies inside or fits: whether no part of the span from offset to offset + width lies more than the Tolerance beyond
 * either end of the edge.
 */
const isWithinEdge = (edge: Segment, offset: number, width: number): boolean =>
  offset >= -tolerance && offset + width <= segmentLength(edge) + tolerance

/** The first problem of an Opening in a Wall, as each check relies on the ones before it, or undefined when it has none. */
const wallOpeningIssue = (
  opening: WallOpening,
  footprint: Corner[],
  edges: FootprintEdge[],
  ceiling: CeilingCorner[][] | undefined
): string | undefined => {
  const { edge, offset, width } = opening
  const segment = segmentsOf(footprint)[edge]
  if (!segment || !edges[edge]) return 'openingsMustReferenceExistingEdge'
  if (edges[edge].kind !== 'wall') return 'openingsMustSitInWall'
  if (!isWithinEdge(segment, offset, width)) return 'openingsMustFitWithinWall'
  if (ceiling && !isBelowFaces(topOf(opening, segment), ceiling, tolerance)) return 'openingsMustStayBelowCeiling'
  return undefined
}

/**
 * The first problem of a Window in the Ceiling, as each check relies on the ones before it, or undefined when it has
 * none. A face that cannot be used is not read.
 */
const roofWindowIssue = (
  roofWindow: RoofWindow,
  ceiling: CeilingCorner[][],
  isFaceUsable: boolean
): string | undefined => {
  const faceCorners = ceiling[roofWindow.face]
  if (faceCorners === undefined) return 'roofWindowsMustReferenceExistingCeilingFace'
  if (!isRoofWindowRectangle(roofWindow)) return 'roofWindowsMustBeRectangles'
  if (isFaceUsable && !isInside(roofWindow.corners, [seenFromAbove(faceCorners)], tolerance))
    return 'roofWindowsMustLieInsideCeilingFace'
  return undefined
}

/** The first problem of a Fixture, as each check relies on the ones before it, or undefined when it has none. */
const fixtureIssue = (
  fixture: Fixture,
  footprint: Corner[],
  ceiling: CeilingCorner[][] | undefined
): string | undefined => {
  if (!isInside(fixture.outline, [footprint], tolerance)) return 'fixturesMustLieInsideFootprint'
  if (!ceiling) return undefined
  if (!isInside(fixture.outline, ceiling.map(seenFromAbove), tolerance)) return 'fixturesMustLieUnderCeiling'
  const outlineAt = (height: number): Point3[] => fixture.outline.map(([x, y]): Point3 => [x, y, height])
  if (fixture.kind === 'beam' && !isBelowFaces(outlineAt(fixture.lowerEdge), ceiling, tolerance))
    return 'beamsMustHangBelowCeiling'
  if (fixture.kind === 'plinth' && !isBelowFaces(outlineAt(fixture.upperEdge), ceiling, tolerance))
    return 'plinthsMustEndBelowCeiling'
  return undefined
}

export const isPrefix = (prefix: PropertyKey[], path: PropertyKey[]): boolean =>
  prefix.every((key, i) => key === path[i])

const geometryShape = z.strictObject({
  footprint: footprintSchema,
  isFootprintMeasured: unmeasured,
  edges: edgesSchema,
  ceiling: ceilingSchema,
  openings: z.array(openingSchema),
  fixtures: z.array(fixtureSchema)
})

export type RoomGeometry = z.infer<typeof geometryShape>

const roomShape = geometryShape.safeExtend({
  id: z.uuid().optional(),
  name: nameSchema,
  // Optional, so a Home file from before Furnishings stays valid.
  furnishings: z.array(furnishingSchema).optional()
})

type RoomShape = z.infer<typeof roomShape>

/**
 * Reports what the criteria find, reading only what they may: a value with a shape issue on it, inside it or on one
 * containing it is left out, and so is a value an earlier criterion found unusable.
 */
const checkCriteria = (
  { footprint, edges, ceiling, openings, fixtures, furnishings = [] }: RoomShape,
  issues: z.core.$ZodIssue[],
  report: (path: PropertyKey[], message: string) => void
): void => {
  // An unknown key leaves the rest intact.
  const shapeIssues = issues.filter(({ code }) => code !== 'unrecognized_keys')
  const isShaped = (...path: PropertyKey[]): boolean =>
    !shapeIssues.some(({ path: at }) => isPrefix(at, path) || isPrefix(path, at))
  /** Whether the list at the path is shaped as a whole, though some of its items may not be. */
  const isListShaped = (...path: PropertyKey[]): boolean => !shapeIssues.some(({ path: at }) => isPrefix(at, path))

  const isFootprintUsable =
    isShaped('footprint') && canUseFootprint(footprint, message => report(['footprint'], message))

  const usableFaces: [number, CeilingCorner[]][] = []
  if (isListShaped('ceiling'))
    for (const [i, face] of ceiling.entries())
      if (isShaped('ceiling', i) && canUseFace(face, message => report(['ceiling', i], message)))
        usableFaces.push([i, face])
  const isCeilingUsable = isShaped('ceiling') && usableFaces.length === ceiling.length
  // The edges are read along the Footprint's corners.
  const canUseEdges = isFootprintUsable && isShaped('edges')

  // A Fixture's outline issues leave it usable, so it is still checked against the Footprint. An unknown kind matches
  // no shape, so its outline is not read; Zod reports it on the kind.
  if (isListShaped('fixtures'))
    for (const [i, fixture] of fixtures.entries()) {
      if (!isShaped('fixtures', i, 'kind') || !isShaped('fixtures', i, 'outline')) continue
      checkFixtureOutline(fixture.outline, message => report(['fixtures', i, 'outline'], message))
    }

  if (canUseEdges && !hasEdgePerCorner(footprint, edges)) report(['edges'], 'edgesMustMatchFootprintCorners')

  if (isFootprintUsable)
    for (const [i, face] of usableFaces)
      if (!isInside(seenFromAbove(face), [footprint], tolerance))
        report(['ceiling', i], 'ceilingFacesMustLieInsideFootprint')

  for (const [position, [i, face]] of usableFaces.entries()) {
    const earlierFaces = usableFaces.slice(0, position).map(([, earlierFace]) => earlierFace)
    if (hasThickOverlapWithEarlierFaces(face, earlierFaces)) report(['ceiling', i], 'ceilingFacesMustNotOverlap')
  }

  if (canUseEdges && isCeilingUsable) {
    const facesFromAbove = ceiling.map(seenFromAbove)
    for (const [i, segment] of segmentsOf(footprint).entries())
      if (edges[i]?.kind === 'wall' && !isInside(segment, facesFromAbove, tolerance))
        report(['edges', i], 'wallsMustLieUnderCeiling')
  }

  // Checks against the Ceiling as a whole skip while any face is unusable.
  const usableCeiling = isCeilingUsable ? ceiling : undefined

  if (isListShaped('openings'))
    for (const [i, opening] of openings.entries()) {
      if (!isShaped('openings', i)) continue
      const message =
        'face' in opening
          ? isListShaped('ceiling') &&
            roofWindowIssue(
              opening,
              ceiling,
              usableFaces.some(([face]) => face === opening.face)
            )
          : isEmptyWindow(opening)
            ? 'windowsMustNotBeEmpty'
            : hasEmptyLeaf(opening)
              ? 'doorLeavesMustMeetInsideDoor'
              : canUseEdges && wallOpeningIssue(opening, footprint, edges, usableCeiling)
      if (message) report(['openings', i], message)
    }

  if (isListShaped('fixtures') && isFootprintUsable)
    for (const [i, fixture] of fixtures.entries()) {
      const message = isShaped('fixtures', i) && fixtureIssue(fixture, footprint, usableCeiling)
      if (message) report(['fixtures', i], message)
    }

  // Unique Names are checked even among Furnishings with issues of their own, so every issue is reported at once.
  if (isListShaped('furnishings'))
    for (const i of indicesOfRepeatedNames(furnishings)) report(['furnishings', i, 'name'], 'nameMustBeUnique')

  // A Piece's edge counts along the Footprint's corners, whether or not the Footprint is usable.
  if (isListShaped('furnishings') && isShaped('footprint'))
    for (const [i, furnishing] of furnishings.entries())
      if (isListShaped('furnishings', i, 'pieces'))
        for (const [j, piece] of furnishing.pieces.entries())
          if (isShaped('furnishings', i, 'pieces', j, 'edge') && footprint[piece.edge] === undefined)
            report(['furnishings', i, 'pieces', j, 'edge'], 'piecesMustReferenceExistingEdge')
}

/**
 * Zod checks the shape of a Room and the bounds of single values, then the criteria run in one pass. The pass runs
 * outside the shape's own checks, as Zod skips those after a non-integer anywhere in the Room: this way a non-integer,
 * like any other shape issue, leaves out only its own value. `z.custom` takes any value, as the shape is checked inside.
 * A Room with a shape issue has no value, so a check of its Storey or Home sees none of its parts; those checks leave out
 * a Room with issues of its own.
 */
export const roomSchema = z.custom<RoomShape>().transform((value, context) => {
  const { data, error } = roomShape.safeParse(value)
  const issues = error?.issues ?? []
  for (const issue of issues) context.addIssue({ ...issue })
  if (typeof value === 'object' && value !== null)
    checkCriteria(value, issues, (path, message) => context.addIssue({ code: 'custom', path, message }))
  return data ?? z.NEVER
})

export type Room = z.infer<typeof roomSchema>

/** A saved Room, which always carries its id and slug, and its saved Furnishings. */
export interface SavedRoom extends Room {
  id: string
  slug: string
  furnishings: SavedFurnishing[]
}
