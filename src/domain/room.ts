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
import { finishSchema, floorFinishSchema, wallFinishSchema } from './finish.ts'
import { checkFixtureOutline, type Fixture, fixtureSchema } from './fixture.ts'
import { chosenFurnishingOf, furnishingSchema, type SavedFurnishing } from './furnishing.ts'
import { readingOf, shapeIssuesOf } from './issue.ts'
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
  name: nameSchema,
  floorFinish: floorFinishSchema.optional(),
  /** That of each Wall whose edge gives none of its own. */
  wallFinish: wallFinishSchema.optional(),
  /** That of every face of the Ceiling and the steps between them. */
  ceilingFinish: finishSchema.optional(),
  // Optional, so a Home file from before Furnishings stays valid.
  furnishings: z.array(furnishingSchema).optional(),
  /** The Name of its Chosen Furnishing. */
  chosenFurnishing: nameSchema.optional()
})

type RoomShape = z.infer<typeof roomShape>

/**
 * Reports what the criteria find, reading only what they may: a value with a shape issue on it, inside it or on one
 * containing it is left out, and so is a value an earlier criterion found unusable.
 */
const checkCriteria = (
  { footprint, edges, ceiling, openings, fixtures, floorFinish, furnishings = [], chosenFurnishing }: RoomShape,
  issues: z.core.$ZodIssue[],
  report: (path: PropertyKey[], message: string) => void
): void => {
  // An unknown key leaves the rest intact, as the criteria read the Room as it came.
  // No criterion reads a Wall's or a Fixture's Finish, so one with an issue leaves the rest of its edge or Fixture to read.
  const { isReadable, isWhole } = readingOf(shapeIssuesOf(issues).filter(({ path }) => !path?.includes('finish')))

  const isFootprintUsable =
    isWhole('footprint') && canUseFootprint(footprint, message => report(['footprint'], message))

  const usableFaces: [number, CeilingCorner[]][] = []
  if (isReadable('ceiling'))
    for (const [i, face] of ceiling.entries())
      if (isWhole('ceiling', i) && canUseFace(face, message => report(['ceiling', i], message)))
        usableFaces.push([i, face])
  const isCeilingUsable = isWhole('ceiling') && usableFaces.length === ceiling.length
  // The edges are read along the Footprint's corners.
  const canUseEdges = isFootprintUsable && isWhole('edges')

  // A Fixture's outline issues leave it usable, so it is still checked against the Footprint. An unknown kind matches
  // no shape, so its outline is not read; Zod reports it on the kind.
  if (isReadable('fixtures'))
    for (const [i, fixture] of fixtures.entries()) {
      if (!isWhole('fixtures', i, 'kind') || !isWhole('fixtures', i, 'outline')) continue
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

  if (isReadable('openings'))
    for (const [i, opening] of openings.entries()) {
      if (!isWhole('openings', i)) continue
      const message =
        'face' in opening
          ? isReadable('ceiling') &&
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

  if (isReadable('fixtures') && isFootprintUsable)
    for (const [i, fixture] of fixtures.entries()) {
      const message = isWhole('fixtures', i) && fixtureIssue(fixture, footprint, usableCeiling)
      if (message) report(['fixtures', i], message)
    }

  // Unique Names are checked even among Furnishings with issues of their own, so every issue is reported at once.
  if (isReadable('furnishings'))
    for (const i of indicesOfRepeatedNames(furnishings)) report(['furnishings', i, 'name'], 'nameMustBeUnique')

  if (
    chosenFurnishing !== undefined &&
    isWhole('chosenFurnishing') &&
    isReadable('furnishings') &&
    furnishings.every((_, i) => isReadable('furnishings', i, 'name')) &&
    !chosenFurnishingOf({ chosenFurnishing, furnishings })
  )
    report(['chosenFurnishing'], 'chosenFurnishingMustNameFurnishing')

  // The edge a Floor is laid along, as a Piece's, counts along the Footprint's corners, whether or not the Footprint is
  // usable.
  if (isWhole('footprint') && isWhole('floorFinish', 'laidWith', 'along')) {
    const along = floorFinish?.laidWith?.along
    if (along !== undefined && footprint[along] === undefined)
      report(['floorFinish', 'laidWith', 'along'], 'floorFinishMustReferenceExistingEdge')
  }

  if (isReadable('furnishings') && isWhole('footprint'))
    for (const [i, furnishing] of furnishings.entries())
      if (isReadable('furnishings', i, 'pieces'))
        for (const [j, piece] of furnishing.pieces.entries())
          if (isWhole('furnishings', i, 'pieces', j, 'edge') && footprint[piece.edge] === undefined)
            report(['furnishings', i, 'pieces', j, 'edge'], 'piecesMustReferenceExistingEdge')
}

/**
 * Zod checks the shape of a Room and the bounds of single values, then the criteria run in one pass. The pass runs
 * outside the shape's own checks, as Zod skips those after a non-integer anywhere in the Room: this way a non-integer,
 * like any other shape issue, leaves out only its own value. `z.custom` takes any value, as the shape is checked inside.
 * A Room given as an object keeps its value through a shape issue, as it came and so without Zod's defaults, such as a
 * Piece's `distance`: a check of its Storey or Home still sees its parts, reading only what its issues leave readable.
 */
export const roomSchema = z.custom<RoomShape>().transform((value, context) => {
  const { data, error } = roomShape.safeParse(value)
  const issues = error?.issues ?? []
  for (const issue of issues) context.addIssue({ ...issue })
  if (typeof value !== 'object' || value === null) return z.NEVER
  checkCriteria(value, issues, (path, message) => context.addIssue({ code: 'custom', path, message }))
  return data ?? value
})

export type Room = z.infer<typeof roomSchema>

/** A saved Room, which always carries its id and slug, and its saved Furnishings. */
export interface SavedRoom extends Room {
  id: string
  slug: string
  furnishings: SavedFurnishing[]
}
