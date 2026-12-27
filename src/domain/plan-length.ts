import { pointAlong, type Segment, segmentsOf } from '../lib/geometry/index.ts'
import { fixtureEdgesShowingLength } from './fixture.ts'
import { isInWall } from './opening.ts'
import type { RoomGeometry } from './room.ts'
import { stretchesOf } from './stretch.ts'
import { isFloorAreaUnmeasured, isUnmeasured } from './unmeasured.ts'

/** A length of a Room its Plan shows. */
export interface PlanLength {
  /** What it is the length of; a Wall is broken where it holds an Opening. */
  readonly kind: 'openEdge' | 'unbrokenWall' | 'brokenWall' | 'opening' | 'stretch' | 'fixtureEdge'
  /** What it is measured along, with the Room to its left. */
  readonly segment: Segment
  /**
   * Whether an Unmeasured part enters it: the Footprint an edge's, the Opening its width, the Footprint and each Opening
   * bounding it a Stretch's, and the Fixture its edges'.
   */
  readonly isUnmeasured: boolean
}

/**
 * The lengths of the Room its Plan shows: each edge of its Footprint, in order, followed by the Openings in it and its
 * Stretches, and then the edges of its Fixtures.
 */
export const planLengthsOf = ({
  footprint,
  isFootprintMeasured,
  edges,
  openings,
  fixtures
}: RoomGeometry): PlanLength[] => {
  const isFootprintUnmeasured = isFootprintMeasured === false
  return [
    ...segmentsOf(footprint).flatMap((edge, i): PlanLength[] => {
      const openingsInWall = openings.filter(opening => isInWall(opening, i))
      const wallKind = openingsInWall.length > 0 ? 'brokenWall' : 'unbrokenWall'
      return [
        {
          kind: edges[i]?.kind === 'open' ? 'openEdge' : wallKind,
          segment: edge,
          isUnmeasured: isFootprintUnmeasured
        },
        ...openingsInWall.map((opening): PlanLength => ({
          kind: 'opening',
          segment: [pointAlong(edge, opening.offset), pointAlong(edge, opening.offset + opening.width)],
          isUnmeasured: isUnmeasured(opening)
        })),
        ...stretchesOf(edge, openingsInWall).map(({ segment, boundingOpenings }): PlanLength => ({
          kind: 'stretch',
          segment,
          isUnmeasured: isFootprintUnmeasured || boundingOpenings.some(isUnmeasured)
        }))
      ]
    }),
    ...fixtures.flatMap((fixture, i) =>
      fixtureEdgesShowingLength(fixture, footprint, fixtures.toSpliced(i, 1)).map((segment): PlanLength => ({
        kind: 'fixtureEdge',
        segment,
        isUnmeasured: isUnmeasured(fixture)
      }))
    )
  ]
}

/** Whether the Room's Plan shows a size that is Unmeasured: its Floor area or one of its lengths. */
export const hasUnmeasuredSizeOnPlan = (room: RoomGeometry): boolean =>
  isFloorAreaUnmeasured(room) || planLengthsOf(room).some(length => length.isUnmeasured)
