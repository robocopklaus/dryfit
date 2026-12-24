import { z } from 'zod'
import {
  distanceToBoundary,
  distanceToRegion,
  hasEnclosedArea,
  hasNoThickOverlapEitherWay,
  pointAlong,
  type Segment,
  segmentLength,
  segmentsOf,
  signedArea
} from '../lib/geometry/index.ts'
import { finishSchema } from './finish.ts'
import { type Corner, footprintCorner } from './footprint.ts'
import type { Solid } from './piece.ts'
import type { RoomGeometry } from './room.ts'
import { length, tolerance, unmeasured } from './tolerance.ts'

/** A Fixture's outline seen from above, whether it is Unmeasured, and its Finish. */
const fixtureFields = {
  outline: z.array(footprintCorner).min(3),
  isMeasured: unmeasured,
  finish: finishSchema.optional()
}

/**
 * A Fixture blocks its outline seen from above: from the Floor up to the Ceiling, for a Beam from its lower edge up to
 * the Ceiling, and for a Plinth from the Floor up to its upper edge.
 */
export const fixtureSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['chimney', 'column', 'stair']), ...fixtureFields }),
  z.strictObject({ kind: z.literal('beam'), ...fixtureFields, lowerEdge: length }),
  z.strictObject({ kind: z.literal('plinth'), ...fixtureFields, upperEdge: length })
])
export type Fixture = z.infer<typeof fixtureSchema>

/** Whether the Fixture covers the Floor beneath it, leaving none to stand on: a chimney, a column or a Plinth. */
export const isCoveringFloor = ({ kind }: Fixture): boolean =>
  kind === 'chimney' || kind === 'column' || kind === 'plinth'

/**
 * Coincide (ADR 0001): whether two Fixtures' outlines coincide seen from above, every corner lying within the Tolerance
 * of its matching corner, whichever corner either outline starts at and whichever way it runs.
 */
export const isCoinciding = (outline: Corner[], other: Corner[]): boolean =>
  outline.length === other.length &&
  [other, other.toReversed()].some(corners =>
    corners.some((_, shift) =>
      outline.every(
        (corner, i) => segmentLength([corner, corners[(i + shift) % corners.length] ?? corner]) <= tolerance
      )
    )
  )

/** Reports the problems of a Fixture's outline. */
export const checkFixtureOutline = (outline: Corner[], report: (message: string) => void): void => {
  if (!hasEnclosedArea(outline, tolerance)) report('fixturesMustEncloseArea')
  if (!hasNoThickOverlapEitherWay(outline, tolerance)) report('fixturesMustNotIntersectThemselves')
}

/**
 * For each of the Room's Fixtures, in order, the edges of its outline that show their length on the Plan: none of a
 * Beam's, as what matters of one is how low it hangs, and of any other Fixture those whose midpoint, where the length
 * sits, lies farther than the Tolerance from the Room's Footprint and from every other Fixture's outline, so the length
 * sits neither outside the Room nor on the other Fixture. Each runs clockwise around its Fixture, so the Room lies to
 * its left as it does of a Footprint's edge.
 */
export const fixtureEdgesShowingLength = ({ footprint, fixtures }: RoomGeometry): Segment[][] =>
  fixtures.map(({ kind, outline }, i) =>
    kind === 'beam'
      ? []
      : segmentsOf(signedArea(outline) > 0 ? outline.toReversed() : outline).filter(edge => {
          const midpoint = pointAlong(edge, segmentLength(edge) / 2)
          return (
            distanceToBoundary(midpoint, footprint) > tolerance &&
            fixtures.every((other, j) => j === i || distanceToRegion(midpoint, other.outline) > tolerance)
          )
        })
  )

/**
 * The space a Fixture takes up: a chimney, a column or a Stair from the Floor up to the Ceiling, a Beam from its lower
 * edge up to the Ceiling, and a Plinth from the Floor up to its upper edge.
 */
export const solidOfFixture = (fixture: Fixture): Solid => ({
  outlines: [fixture.outline],
  bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
  ...(fixture.kind === 'plinth'
    ? { top: fixture.upperEdge, isUnderCeiling: false }
    : { top: Infinity, isUnderCeiling: true })
})
