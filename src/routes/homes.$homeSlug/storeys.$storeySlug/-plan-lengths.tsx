import type { ComponentProps } from 'react'
import { type PlanLength, planLengthsOf, type SavedRoom } from '@/domain/index.ts'
import { clippedTo, Length, type PlanBounds } from './-plan-label.tsx'

interface RoomLengthsProps {
  readonly bounds: PlanBounds
  readonly room: SavedRoom
  /** Whether the Plan shows the Room alone. */
  readonly isAlone: boolean
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
}

/** Where a length of each kind lies, and on what. */
type Places = Record<PlanLength['kind'], Pick<ComponentProps<typeof Length>, 'isOutside' | 'linesAway' | 'ground'>>

/** On the Storey's Plan every length lies inside its Room, those of an edge's parts a line further in. */
const placesOnStorey: Places = {
  openEdge: { linesAway: 0 },
  unbrokenWall: { linesAway: 0 },
  brokenWall: { linesAway: 0 },
  opening: { linesAway: 1 },
  stretch: { linesAway: 1 },
  fixtureEdge: { linesAway: 0 }
}

/**
 * Around the Room alone no neighbour is shown, so there the lengths of its edges and their parts stand outside, clear of
 * its Pieces, as in a building drawing: a Stretch's and that of a Wall no Opening breaks on its ruler, an Opening's next
 * to the edge, where the ruler opens, an Open edge's there too, as it has no ruler, and a broken Wall's a line further
 * out.
 */
const placesAroundRoom: Places = {
  openEdge: { isOutside: true, linesAway: 0, ground: 'mat' },
  unbrokenWall: { isOutside: true, linesAway: 0, ground: 'ruler' },
  brokenWall: { isOutside: true, linesAway: 1, ground: 'mat' },
  opening: { isOutside: true, linesAway: 0, ground: 'mat' },
  stretch: { isOutside: true, linesAway: 0, ground: 'ruler' },
  fixtureEdge: { linesAway: 0, ground: 'mat-inside' }
}

/** The lengths of a Room's edges, Openings, Stretches and Fixtures, laid over the Plan. */
export const RoomLengths = ({ bounds, room, isAlone, metreFormat }: RoomLengthsProps) => {
  const places = isAlone ? placesAroundRoom : placesOnStorey
  const lengths = planLengthsOf(room)
  const show = ({ kind, ...length }: PlanLength, i: number) => (
    <Length key={i} bounds={bounds} metreFormat={metreFormat} {...length} {...places[kind]} />
  )
  return (
    <>
      {lengths.filter(({ kind }) => kind !== 'fixtureEdge').map(show)}
      {/* Around the Room alone they end where its Footprint does, so none lies on a Wall's ruler. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={isAlone ? clippedTo(bounds, room.footprint) : undefined}
      >
        {lengths.filter(({ kind }) => kind === 'fixtureEdge').map(show)}
      </div>
    </>
  )
}
