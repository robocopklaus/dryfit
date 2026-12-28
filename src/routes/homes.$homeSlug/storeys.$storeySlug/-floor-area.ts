import { floorAreaOf, isFloorAreaUnmeasured, type SavedRoom } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

/** The Room's Floor area in square metres, after ≈ where it is Unmeasured. */
export const floorAreaLabelOf = (room: SavedRoom): string => {
  // To 0.1 m², as the Tolerance along a Room's edges makes a second decimal noise.
  const numberFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const size = m.floorArea({ area: numberFormat.format(floorAreaOf(room) / 1_000_000) })
  return isFloorAreaUnmeasured(room) ? m.unmeasuredSize({ size }) : size
}
