import { fixtureEdgesShowingLength, isInWall, type SavedRoom, stretchesOf, unmeasuredSizesOf } from '@/domain/index.ts'
import { pointAlong, segmentsOf } from '@/lib/geometry/index.ts'
import { clippedTo, Length, type PlanBounds } from './-plan-label.tsx'
import { isBroken } from './-plan-ruler.tsx'

interface RoomLengthsProps {
  readonly bounds: PlanBounds
  readonly room: SavedRoom
  /** Whether the Plan shows the Room alone. */
  readonly isAlone: boolean
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
}

/**
 * The lengths of a Room's edges, Openings, Stretches and Fixtures, laid over the Plan. On the Storey's Plan those of the
 * edges and their parts lie inside the Room, the parts a line further in. Around the Room alone no neighbour is shown, so
 * there they stand outside, clear of its Pieces, as in a building drawing: a Stretch's and that of a Wall no Opening
 * breaks on its ruler, an Opening's next to the edge, where the ruler opens, and a broken Wall's a line further out.
 */
export const RoomLengths = ({ bounds, room, isAlone, metreFormat }: RoomLengthsProps) => {
  const stretches = stretchesOf(room)
  const unmeasured = unmeasuredSizesOf(room)
  const shared = { bounds, metreFormat }
  const part = { ...shared, isOutside: isAlone, linesAway: isAlone ? 0 : 1 }
  const patch = isAlone ? 'mat' : undefined
  return (
    <>
      {segmentsOf(room.footprint).flatMap((edge, i) => [
        <Length
          key={i}
          {...shared}
          segment={edge}
          isOutside={isAlone}
          linesAway={isAlone && isBroken(room, i) ? 1 : 0}
          isUnmeasured={unmeasured.isEdgeLengthUnmeasured}
          ground={isAlone && !isBroken(room, i) && room.edges[i]?.kind !== 'open' ? 'ruler' : patch}
        />,
        ...room.openings.flatMap((opening, j) =>
          isInWall(opening, i)
            ? [
                <Length
                  key={`${i}-opening-${j}`}
                  {...part}
                  segment={[pointAlong(edge, opening.offset), pointAlong(edge, opening.offset + opening.width)]}
                  isUnmeasured={unmeasured.isOpeningWidthUnmeasured[j]}
                  ground={patch}
                />
              ]
            : []
        ),
        ...(stretches[i] ?? []).map((stretch, j) => (
          <Length
            key={`${i}-stretch-${j}`}
            {...part}
            segment={stretch}
            isUnmeasured={unmeasured.isStretchLengthUnmeasured[i]?.[j]}
            ground={isAlone ? 'ruler' : undefined}
          />
        ))
      ])}
      {/* Around the Room alone they end where its Footprint does, so none lies on a Wall's ruler. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={isAlone ? clippedTo(bounds, room.footprint) : undefined}
      >
        {fixtureEdgesShowingLength(room).flatMap((edges, i) =>
          edges.map((edge, j) => (
            <Length
              key={`${i}-${j}`}
              {...shared}
              segment={edge}
              linesAway={0}
              isUnmeasured={unmeasured.isFixtureEdgeLengthUnmeasured[i]}
              ground={isAlone ? 'mat-inside' : undefined}
            />
          ))
        )}
      </div>
    </>
  )
}
