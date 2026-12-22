import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { cn } from 'cn'
import {
  type Fixture,
  fixtureEdgesShowingLength,
  floorAreaOf,
  hasUnmeasuredSizeOnPlan,
  isCoveringFloor,
  isInWall,
  leavesFromAbove,
  type PieceBox,
  type SavedRoom,
  type Storey,
  stretchesOf,
  unmeasuredSizesOf
} from '@/domain/index.ts'
import { type Point, pointAlong, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { OpeningSymbol } from './-opening-symbol.tsx'
import { Length, ProductName, placedAt } from './-plan-label.tsx'
import { PlanLine, PlanOutline, svgPoint } from './-plan-line.tsx'

/** A chimney or a column: solid from the Floor to the Ceiling, so the Plan cuts it as it does a Wall. */
const isCut = ({ kind }: Fixture): boolean => kind === 'chimney' || kind === 'column'

/**
 * A Fixture seen from above: a chimney or a column filled like a Wall, as a cut part is in a plan, a Stair a thin
 * outline, as it can be walked on, a Plinth one too, as a plan cuts at about 1 m and draws a low part as a visible
 * edge, and a Beam a thin dashed one, as it leaves the space beneath it free. The Plan does not know which way a Stair
 * leads.
 */
const FixtureSymbol = (fixture: Fixture) =>
  isCut(fixture) ? (
    <polygon points={fixture.outline.map(svgPoint).join(' ')} className="fill-foreground" />
  ) : (
    <PlanOutline corners={fixture.outline} isDashed={fixture.kind === 'beam'} />
  )

/** Whether an Opening breaks the Room's edge with the index. */
const isBroken = ({ openings }: SavedRoom, edge: number): boolean => openings.some(opening => isInWall(opening, edge))

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
  /** The one Room of the Storey whose Plan it is; without it, it is the Storey's. */
  readonly roomAlone?: SavedRoom
  /**
   * The boxes of the Pieces shown: of each Room's first Furnishing, given when the Storey's Plan shows its Rooms
   * furnished, or of the Furnishing the Room's Plan shows.
   */
  readonly boxes?: PieceBox[] | undefined
}

/**
 * Where a Room's name lies: the point of its Footprint farthest from its edges and its chimneys, columns and Plinths, to
 * 10 mm.
 */
const namePointOf = ({ footprint, fixtures }: SavedRoom): Point => {
  const [x, y] = polylabel([footprint, ...fixtures.filter(isCoveringFloor).map(({ outline }) => outline)], 10)
  return [x, y]
}

/**
 * The Storey's Plan, or that of one of its Rooms alone: the Footprint of each Room it shows and its Fixtures in place,
 * seen from above, each Wall a heavy line broken by its Openings and each Open edge a thin one, all as wide on screen at
 * any scale, with each Opening's and each Fixture's symbol. Every Room's lines lie above every Footprint, so a
 * neighbour's Footprint hides none of them, and every Beam above all else.
 *
 * Every edge of every Footprint, Open edges included, shows its whole length, even where Openings break its Wall line,
 * and every Opening in a Wall its whole width and every Stretch its length, in each Room of a pair; and every edge of a
 * chimney, a column, a Stair or a Plinth that stands free its length, outside it; all muted, and hidden from assistive
 * technology, which cannot see what they measure. On the Storey's Plan the lengths of the edges and their parts lie
 * inside the Room, the whole length next to its edge and the parts a line further in. On the Room's, where no neighbour
 * lies, they stand outside it, clear of its Pieces, as in a building drawing: the parts next to their edge and its whole
 * length a line further out, or next to the edge where no Opening breaks it. A length or a Floor area that an Unmeasured
 * part enters reads ≈ before its number; lines and outlines stay alike.
 *
 * Each Piece shown is the outline of its box seen from above, as furniture beneath the cut: thin, dashed where its
 * underside lies above the Floor, as a Beam is, and heavy in the destructive colour where it does not fit; it lies above
 * the Footprints, beneath everything else. On the Room's Plan it carries its Product's Name where that fits its
 * width, hidden from assistive technology, as the page lists the Products; on the Storey's it carries no label.
 *
 * On the Storey's Plan each Room's name links to the Room's Plan, with its first Furnishing when the Plan shows its Rooms
 * furnished. It keeps its size on screen like the lettering on a plan, and sits at the point of the Footprint farthest
 * from its edges and its chimneys, columns and Plinths, so inside even an L-shaped Room and beside a column in its
 * middle; a Stair or a Beam does not push it aside, so a stairwell a Stair fills still shows its name. A muted line under
 * the name, centred like it but not part of its link, so a screen reader does not read it as the link's name, shows the
 * Room's Floor area to 0.1 m². The Room's Plan shows the Floor area below it instead, clear of its Pieces, with what its
 * Floor's Finish is called.
 *
 * The Plan, every Leaf included, fits the space beside or below what the page shows in its top left corner, above a
 * muted line that ends with what ≈ means where a Room shows a size that reads ≈.
 */
export const PlanView = ({ homeSlug, storey, roomAlone, boxes }: PlanViewProps) => {
  const rooms = roomAlone ? [roomAlone] : storey.rooms
  // A Leaf swinging out of its Room may reach beyond every Footprint.
  const points = rooms.flatMap(room => [
    ...room.footprint,
    ...room.openings.flatMap(opening => leavesFromAbove(room, opening).map(({ open }) => open))
  ])
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.max(...ys)
  const width = Math.max(...xs) - left
  const height = top - Math.min(...ys)
  const bounds = { left, top, width, height }
  const stretchesByRoom = rooms.map(stretchesOf)
  const unmeasuredByRoom = rooms.map(unmeasuredSizesOf)
  const metreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // To 0.1 m², as the Tolerance along a Room's edges makes a second decimal noise.
  const squareMetreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const floorAreas = rooms.map((room, i) => {
    const size = m.floorArea({ area: squareMetreFormat.format(floorAreaOf(room) / 1_000_000) })
    return unmeasuredByRoom[i]?.isFloorAreaUnmeasured ? m.unmeasuredSize({ size }) : size
  })
  const hasLegend = rooms.some(hasUnmeasuredSizeOnPlan)
  // Where the lengths of the edges and their parts lie: outside the Room alone, the parts next to its edge.
  const isOutside = roomAlone !== undefined
  const partLinesAway = isOutside ? 0 : 1
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 self-stretch p-4">
      {/* The Room's Plan keeps a margin as wide as the two lines of lengths outside the Room. */}
      <div
        className={cn(
          '[container-type:size] flex min-h-0 w-full flex-1 items-center justify-center',
          roomAlone && 'p-9'
        )}
      >
        {/* As wide as the space allows at the Plan's proportions, so the names and lengths laid over it by percentage
            land where the SVG draws their Rooms and edges. */}
        <div
          className="relative"
          style={{ width: `min(100cqw, 100cqh * ${width / height})`, aspectRatio: `${width} / ${height}` }}
        >
          {/* SVG counts y downward, the Plan upward, so y is negated to show the Storey from above, not mirrored. */}
          <svg
            viewBox={`${left} ${-top} ${width} ${height}`}
            className="size-full overflow-visible"
            role="img"
            aria-label={m.plan()}
          >
            {rooms.map(room => (
              <polygon key={room.id} points={room.footprint.map(svgPoint).join(' ')} className="fill-muted" />
            ))}
            {boxes?.map(({ corners, bottom, conflicts }, i) => (
              <PlanOutline key={i} corners={corners} isDashed={bottom > 0} isFitting={conflicts.length === 0} />
            ))}
            {rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind !== 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
            {rooms.map((room, roomIndex) => {
              const stretches = stretchesByRoom[roomIndex] ?? []
              return (
                <g key={room.id}>
                  {segmentsOf(room.footprint).flatMap((edge, i) =>
                    (isBroken(room, i) ? (stretches[i] ?? []) : [edge]).map(([from, to], j) => (
                      <PlanLine key={`${i}-${j}`} from={from} to={to} isHeavy={room.edges[i]?.kind !== 'open'} />
                    ))
                  )}
                  {room.openings.map((opening, i) => (
                    <OpeningSymbol key={i} rooms={rooms} room={room} opening={opening} />
                  ))}
                </g>
              )
            })}
            {rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind === 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
          </svg>
          {rooms.flatMap((room, roomIndex) =>
            segmentsOf(room.footprint).flatMap((edge, i) => [
              <Length
                key={`${room.id}-${i}`}
                bounds={bounds}
                segment={edge}
                isOutside={isOutside}
                linesAway={isOutside && isBroken(room, i) ? 1 : 0}
                metreFormat={metreFormat}
                isUnmeasured={unmeasuredByRoom[roomIndex]?.isEdgeLengthUnmeasured}
              />,
              ...room.openings.flatMap((opening, j) =>
                isInWall(opening, i)
                  ? [
                      <Length
                        key={`${room.id}-${i}-${j}`}
                        bounds={bounds}
                        segment={[pointAlong(edge, opening.offset), pointAlong(edge, opening.offset + opening.width)]}
                        isOutside={isOutside}
                        linesAway={partLinesAway}
                        metreFormat={metreFormat}
                        isUnmeasured={unmeasuredByRoom[roomIndex]?.isOpeningWidthUnmeasured[j]}
                      />
                    ]
                  : []
              )
            ])
          )}
          {rooms.flatMap((room, roomIndex) =>
            (stretchesByRoom[roomIndex] ?? []).flatMap((stretches, i) =>
              stretches.map((stretch, j) => (
                <Length
                  key={`${room.id}-${i}-${j}`}
                  bounds={bounds}
                  segment={stretch}
                  isOutside={isOutside}
                  linesAway={partLinesAway}
                  metreFormat={metreFormat}
                  isUnmeasured={unmeasuredByRoom[roomIndex]?.isStretchLengthUnmeasured[i]?.[j]}
                />
              ))
            )
          )}
          {rooms.flatMap((room, roomIndex) =>
            fixtureEdgesShowingLength(room).flatMap((edges, i) =>
              edges.map((edge, j) => (
                <Length
                  key={`${room.id}-${i}-${j}`}
                  bounds={bounds}
                  segment={edge}
                  linesAway={0}
                  metreFormat={metreFormat}
                  isUnmeasured={unmeasuredByRoom[roomIndex]?.isFixtureEdgeLengthUnmeasured[i]}
                />
              ))
            )
          )}
          {roomAlone
            ? boxes?.map((box, i) => <ProductName key={i} bounds={bounds} box={box} />)
            : rooms.map((room, i) => (
                <div
                  key={room.id}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap"
                  style={placedAt(bounds, namePointOf(room))}
                >
                  <Link
                    to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
                    params={{ homeSlug, storeySlug: storey.slug, roomSlug: room.slug }}
                    search={{ view: 'plan', furnishing: boxes ? room.furnishings[0]?.slug : undefined }}
                    className="text-sm font-medium underline underline-offset-4"
                  >
                    {room.name}
                  </Link>
                  <span className="text-xs text-muted-foreground tabular-nums">{floorAreas[i]}</span>
                </div>
              ))}
        </div>
      </div>
      {(roomAlone || hasLegend) && (
        <p className="flex flex-wrap justify-center gap-x-4 text-center text-xs text-muted-foreground">
          {roomAlone && <span className="tabular-nums">{floorAreas[0]}</span>}
          {roomAlone?.floorFinish?.description !== undefined && (
            <span>{m.floorFinish({ description: roomAlone.floorFinish.description })}</span>
          )}
          {hasLegend && <span>{m.unmeasuredLegend()}</span>}
        </p>
      )}
    </div>
  )
}
