import { type Fixture, isCoveringFloor } from './fixture.ts'
import type { Opening } from './opening.ts'
import type { RoomGeometry } from './room.ts'

export const isUnmeasured = (part: Opening | Fixture): boolean => 'isMeasured' in part && part.isMeasured === false

/** Whether the Room's Footprint is Unmeasured, or a chimney, column or Plinth, which its Floor area leaves out. */
export const isFloorAreaUnmeasured = ({ isFootprintMeasured, fixtures }: RoomGeometry): boolean =>
  isFootprintMeasured === false || fixtures.filter(isCoveringFloor).some(isUnmeasured)

/** Whether anything in the Room is Unmeasured: its Footprint, an Opening or a Fixture. */
export const hasUnmeasuredPart = ({ isFootprintMeasured, openings, fixtures }: RoomGeometry): boolean =>
  isFootprintMeasured === false || [...openings, ...fixtures].some(isUnmeasured)
