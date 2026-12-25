import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { cn } from 'cn'
import {
  type Distance,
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
import { PieceLinks } from './-piece-links.tsx'
import { BarrierTape, DistanceRuler, WallRulers } from './-plan-ruler.tsx'
import { DistanceLength, Length, type PlanBounds, ProductName, placedAt } from './-plan-label.tsx'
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

/** Each full metre between the two, in millimetres. */
const metresFrom = (from: number, to: number) =>
  Array.from({ length: Math.ceil((to - from) / 1000) }, (_, i) => (Math.ceil(from / 1000) + i) * 1000)

/** The mat's lines, each 1 m of the Home's frame, far enough around the Plan to fill any page. */
const gridOf = ({ left, top, width, height }: PlanBounds): string => {
  const reach = 5 * Math.max(width, height)
  return [
    ...metresFrom(left - reach, left + width + reach).map(x => `M${x} ${-top - reach}V${height - top + reach}`),
    ...metresFrom(-top - reach, height - top + reach).map(y => `M${left - reach} ${y}H${left + width + reach}`)
  ].join('')
}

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
  /** On a Room's Plan, the index of the Piece picked among the boxes. */
  readonly picked?: number | undefined
  /** The Distances of the Piece picked. */
  readonly distances?: Distance[]
}

/**
 * Where a Room's name lies: the point of its Footprint farthest from its edges and its chimneys, columns and Plinths, to
 * 10 mm, so inside even an L-shaped Room and beside a column in its middle. A Stair or a Beam does not push it aside, so
 * a stairwell a Stair fills still shows its name.
 */
const namePointOf = ({ footprint, fixtures }: SavedRoom): Point => {
  const [x, y] = polylabel([footprint, ...fixtures.filter(isCoveringFloor).map(({ outline }) => outline)], 10)
  return [x, y]
}

/**
 * The Storey's Plan, or that of one of its Rooms alone, fitted into the space the page leaves it. Lines keep their width
 * and lettering its size on screen at any scale, as in a drawing. A size that an Unmeasured part enters reads ≈; its
 * lines stay as they are.
 */
export const PlanView = ({ homeSlug, storey, roomAlone, boxes, picked, distances = [] }: PlanViewProps) => {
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
  const pickedBox = picked === undefined ? undefined : boxes?.[picked]
  const viewBox = `${left} ${-top} ${width} ${height}`
  const stretchesByRoom = rooms.map(stretchesOf)
  const unmeasuredByRoom = rooms.map(unmeasuredSizesOf)
  const metreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // To 0.1 m², as the Tolerance along a Room's edges makes a second decimal noise.
  const squareMetreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const floorAreas = rooms.map((room, i) => {
    const size = m.floorArea({ area: squareMetreFormat.format(floorAreaOf(room) / 1_000_000) })
    return unmeasuredByRoom[i]?.isFloorAreaUnmeasured ? m.unmeasuredSize({ size }) : size
  })
  const hasLegend = rooms.some(hasUnmeasuredSizeOnPlan) || distances.some(({ isUnmeasured }) => isUnmeasured)
  // The lengths of the edges and their parts lie inside each Room on the Storey's Plan, the parts a line further in.
  // Around the Room alone no neighbour is shown, so there they stand outside, clear of its Pieces, as in a building
  // drawing: the parts next to the edge and its whole length a line further out, or next to it where no Opening breaks it.
  const isOutside = roomAlone !== undefined
  const partLinesAway = isOutside ? 0 : 1
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch overflow-hidden bg-mat pb-4 text-foreground on-mat">
      {/* The Room's Plan keeps a margin as wide as the two lines of lengths outside the Room. */}
      <div
        className={cn(
          '[container-type:size] flex min-h-0 w-full flex-1 items-center justify-center',
          roomAlone ? 'p-12' : 'p-4'
        )}
      >
        {/* As wide as the space allows at the Plan's proportions, so the names and lengths laid over it by percentage
            land where the SVG draws their Rooms and edges. */}
        <div
          className="relative"
          style={{ width: `min(100cqw, 100cqh * ${width / height})`, aspectRatio: `${width} / ${height}` }}
        >
          {/* SVG counts y downward, the Plan upward, so y is negated to show the Storey from above, not mirrored. */}
          <svg viewBox={viewBox} className="absolute inset-0 size-full overflow-visible" aria-hidden>
            <path d={gridOf(bounds)} vectorEffect="non-scaling-stroke" className="stroke-mat-lines stroke-1" />
          </svg>
          {roomAlone && <WallRulers bounds={bounds} room={roomAlone} />}
          <svg viewBox={viewBox} className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {rooms.map(room => (
              <polygon key={room.id} points={room.footprint.map(svgPoint).join(' ')} className="fill-mat-inside" />
            ))}
            {pickedBox && <polygon points={pickedBox.corners.map(svgPoint).join(' ')} className="fill-ruler-yellow" />}
          </svg>
          {boxes?.map((box, i) => box.conflicts.length > 0 && <BarrierTape key={i} bounds={bounds} box={box} />)}
          <svg viewBox={viewBox} className="relative size-full overflow-visible" role="img" aria-label={m.plan()}>
            {/* Every Footprint comes first, so a neighbour's hides no line of a Room, and the Beams last, above all else.
                The Pieces are furniture beneath the cut, so they lie above the Footprints and under every line. */}
            {boxes?.map(
              ({ corners, bottom, conflicts }, i) =>
                (bottom === 0 || conflicts.length === 0) && (
                  <PlanOutline key={i} corners={corners} isDashed={bottom > 0} />
                )
            )}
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
                    roomAlone && room.edges[i]?.kind !== 'open'
                      ? []
                      : (isBroken(room, i) ? (stretches[i] ?? []) : [edge]).map(([from, to], j) => (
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
          <div
            className="pointer-events-none absolute inset-0"
            style={
              roomAlone && {
                clipPath: `polygon(${roomAlone.footprint.map(([x, y]) => `${((x - left) / width) * 100}% ${((top - y) / height) * 100}%`).join(', ')})`
              }
            }
          >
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
          </div>
          {distances.map((distance, i) => (
            <DistanceRuler key={i} bounds={bounds} distance={distance} />
          ))}
          {roomAlone && boxes && (
            <PieceLinks viewBox={viewBox} footprint={roomAlone.footprint} boxes={boxes} picked={picked} />
          )}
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
                isPrinted={isOutside && !isBroken(room, i) && room.edges[i]?.kind !== 'open'}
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
                  isPrinted={isOutside}
                />
              ))
            )
          )}
          {roomAlone
            ? boxes?.map((box, i) => <ProductName key={i} bounds={bounds} box={box} isPicked={i === picked} />)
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
                  {/* Outside the link, so a screen reader does not read it as part of the link's name. */}
                  <span className="text-xs text-muted-foreground tabular-nums">{floorAreas[i]}</span>
                </div>
              ))}
          {distances.map((distance, i) => (
            <DistanceLength key={i} bounds={bounds} distance={distance} metreFormat={metreFormat} />
          ))}
        </div>
      </div>
      {(roomAlone || hasLegend) && (
        <p className="z-10 flex flex-wrap justify-center gap-x-4 self-center rounded-sm bg-mat px-2 text-center text-xs text-muted-foreground">
          {/* Here, not in the Room's middle, clear of its Pieces. */}
          {roomAlone && <span className="tabular-nums">{floorAreas[0]}</span>}
          {roomAlone?.floorFinish?.description !== undefined && (
            <span>{m.floorFinish({ description: roomAlone.floorFinish.description })}</span>
          )}
          {hasLegend && <span>{m.unmeasuredLegend()}</span>}
          {/* Nothing on a touch screen tells that a Piece can be picked. */}
          {roomAlone && boxes && boxes.length > 0 && picked === undefined && <span>{m.pickPiece()}</span>}
        </p>
      )}
    </div>
  )
}
