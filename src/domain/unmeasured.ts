import { type Fixture, fixtureEdgesShowingLength, isCoveringFloor } from './fixture.ts'
import type { Opening } from './opening.ts'
import type { RoomGeometry } from './room.ts'
import { boundedStretchesOf } from './stretch.ts'

/** Which of a Room's sizes the Plan shows are Unmeasured, laid out as the Room lists its parts. */
export interface UnmeasuredSizes {
  /** Whether its Footprint's edge lengths are, all of them alike. */
  readonly isEdgeLengthUnmeasured: boolean
  /** By Opening, whether its width is: never a roof Window's. */
  readonly isOpeningWidthUnmeasured: boolean[]
  /** By edge of its Footprint, whether each Stretch's length is, as `stretchesOf` lists them. */
  readonly isStretchLengthUnmeasured: boolean[][]
  /** By Fixture, whether its edge lengths are, all of them alike. */
  readonly isFixtureEdgeLengthUnmeasured: boolean[]
  readonly isFloorAreaUnmeasured: boolean
}

export const isUnmeasured = (part: Opening | Fixture): boolean => 'isMeasured' in part && part.isMeasured === false

/**
 * A size is Unmeasured once an Unmeasured part enters it: an edge's length its Footprint, an Opening's width the
 * Opening, a Stretch's length its Wall's Footprint and each Opening bounding it, a Fixture's edge length the Fixture,
 * and the Floor area its Footprint and each chimney, column and Plinth, which the Floor area leaves out.
 */
export const unmeasuredSizesOf = (room: RoomGeometry): UnmeasuredSizes => {
  const isFootprintUnmeasured = room.isFootprintMeasured === false
  return {
    isEdgeLengthUnmeasured: isFootprintUnmeasured,
    isOpeningWidthUnmeasured: room.openings.map(isUnmeasured),
    isStretchLengthUnmeasured: boundedStretchesOf(room).map(stretches =>
      stretches.map(({ boundingOpenings }) => isFootprintUnmeasured || boundingOpenings.some(isUnmeasured))
    ),
    isFixtureEdgeLengthUnmeasured: room.fixtures.map(isUnmeasured),
    isFloorAreaUnmeasured: isFootprintUnmeasured || room.fixtures.filter(isCoveringFloor).some(isUnmeasured)
  }
}

/** Whether the Plan shows a size of the Room that reads ≈: a Fixture's edge lengths count only where it shows some. */
export const hasUnmeasuredSizeOnPlan = (room: RoomGeometry): boolean => {
  const sizes = unmeasuredSizesOf(room)
  const fixtureEdges = fixtureEdgesShowingLength(room)
  return (
    sizes.isEdgeLengthUnmeasured ||
    sizes.isFloorAreaUnmeasured ||
    sizes.isOpeningWidthUnmeasured.includes(true) ||
    sizes.isStretchLengthUnmeasured.flat().includes(true) ||
    sizes.isFixtureEdgeLengthUnmeasured.some(
      (isFixtureUnmeasured, i) => isFixtureUnmeasured && (fixtureEdges[i]?.length ?? 0) > 0
    )
  )
}
