import { coveredArea, signedArea } from '../lib/geometry/index.ts'
import { isCoveringFloor } from './fixture.ts'
import type { RoomGeometry } from './room.ts'

/**
 * A Room's Floor area in square millimetres: its Footprint's area less what its chimneys, columns and Plinths cover of
 * it, counted once where they overlap.
 */
export const floorAreaOf = ({ footprint, fixtures }: RoomGeometry): number =>
  signedArea(footprint) -
  coveredArea(
    footprint,
    fixtures.filter(isCoveringFloor).map(({ outline }) => outline)
  )
