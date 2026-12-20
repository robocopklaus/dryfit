import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import type { CSSProperties } from 'react'
import {
  type Fixture,
  fixtureEdgesShowingLength,
  floorAreaOf,
  isCoveringFloor,
  leavesFromAbove,
  type PieceBox,
  type Storey,
  stretchesOf,
  unmeasuredSizesOf
} from '@/domain/index.ts'
import { type Point, pointAlong, type Segment, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { OpeningSymbol } from './-opening-symbol.tsx'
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

/** The part of the Plan the page shows, in millimetres: its top left corner, its width and its height. */
interface PlanBounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Where an element laid over the Plan lies so its middle lands on a point of the Plan, as CSS. */
const placedAt = ({ left, top, width, height }: PlanBounds, [x, y]: Point): CSSProperties => ({
  left: `${((x - left) / width) * 100}%`,
  top: `${((top - y) / height) * 100}%`
})

/**
 * How far the middle of an edge's length lies inside its Room on screen, clear of a Wall's heavy line; an Opening's
 * width and a Stretch's length lie a line further in.
 */
const lengthInset = '0.75rem'

interface LengthProps {
  readonly bounds: PlanBounds
  /**
   * A segment with its Room to its left: an edge, the part of one an Opening breaks or a Stretch, running
   * counterclockwise around its Room's Footprint, or an edge of a Fixture running clockwise around it.
   */
  readonly segment: Segment
  /** How many lines further inside its Room than an edge's length it sits. */
  readonly linesInward: number
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
  /** Whether an Unmeasured part enters the length, which then reads ≈ before its number. */
  readonly isUnmeasured?: boolean | undefined
}

/**
 * A segment's length in metres, midway along it and parallel to it, inside its Room, which lies to the left of the
 * segment, so outside a Fixture whose edge it is, after ≈ where it is Unmeasured. It reads left to right or bottom to
 * top, never upside down, and keeps its size on screen. Its box is as long as the segment on screen, and a length too
 * long for it wraps past an empty first item onto a second line its box cuts off, so it shows only while it fits along
 * its segment, ≈ included.
 */
const Length = ({ bounds, segment, linesInward, metreFormat, isUnmeasured }: LengthProps) => {
  const length = segmentLength(segment)
  const size = metreFormat.format(length / 1000)
  const [[ax, ay], [bx, by]] = segment
  // Clockwise on screen, as SVG counts y downward.
  const angle = (Math.atan2(ay - by, bx - ax) * 180) / Math.PI
  const isReversed = angle >= 90 || angle < -90
  const readingAngle = isReversed ? angle - Math.sign(angle) * 180 : angle
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute flex h-lh flex-wrap justify-center overflow-hidden text-xs text-muted-foreground tabular-nums before:h-full before:content-['']"
      style={{
        ...placedAt(bounds, pointAlong(segment, length / 2)),
        width: `${(length / bounds.width) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${readingAngle}deg) translateY(calc(${isReversed ? 1 : -1} * (${lengthInset} + ${linesInward}lh)))`
      }}
    >
      {isUnmeasured ? m.unmeasuredSize({ size }) : size}
    </span>
  )
}

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
  /** The boxes of the Pieces of each Room's first Furnishing, given when the Plan shows its Rooms furnished. */
  readonly boxes?: PieceBox[] | undefined
}

/**
 * How close, in millimetres, a Room's name comes to the point of its Footprint farthest from its edges and its
 * chimneys, columns and Plinths.
 */
const labelPrecision = 10

/**
 * The Storey's Plan: the Footprints of its Rooms and their Fixtures in place, seen from above, each Wall a heavy line
 * broken by its Openings and each Open edge a thin one, all as wide on screen at any scale, with each Opening's and each
 * Fixture's symbol. Every Room's lines lie above every Footprint, so a neighbour's Footprint hides none of them, and
 * every Beam above all else. Each Room's name links to its page, keeps its size on screen like the lettering on a plan,
 * and sits at the point of its Footprint farthest from its edges and its chimneys, columns and Plinths, so inside
 * even an L-shaped Room and beside a column in its middle; a Stair or a Beam does not push it aside, so a stairwell a
 * Stair fills still shows its name. A muted line under the name, centred like it but not part of its link, so a
 * screen reader does not read it as the link's name, shows the Room's Floor area to 0.1 m²; the two sit together at
 * that point. Every edge of every Footprint, Open edges included, shows its whole length, even where Openings break its
 * Wall line, and every Opening in a Wall its whole width and every Stretch its length, one line further inside its
 * Room, in each Room of a pair; and every edge of a chimney, a column, a Stair or a Plinth that stands free its length,
 * outside it; all smaller than the names and muted, and hidden from assistive technology, which cannot see what they measure.
 * A length or a Floor area that an Unmeasured part enters reads ≈ before its number; lines and outlines stay alike.
 * Furnished, each Piece is the outline of its box seen from above, as furniture beneath the cut: thin, dashed where its
 * underside lies above the Floor, as a Beam is, and heavy in the destructive colour where it does not fit; it lies above
 * the Footprints, beneath everything else, and carries no label. Each Room's name then links to its page with its first
 * Furnishing, and without one for a Room that has none.
 * The Plan, every Leaf included, fits the space beside or below what the page shows in its top left corner, above a
 * muted legend that says what ≈ means, shown only where the Plan shows a size that reads ≈.
 */
export const PlanView = ({ homeSlug, storey, boxes }: PlanViewProps) => {
  // A Leaf swinging out of its Room may reach beyond every Footprint.
  const points = storey.rooms.flatMap(room => [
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
  const stretchesByRoom = storey.rooms.map(stretchesOf)
  const unmeasuredByRoom = storey.rooms.map(unmeasuredSizesOf)
  const fixtureEdgesByRoom = storey.rooms.map(fixtureEdgesShowingLength)
  // An edge's or a Stretch's length reads ≈ only where the Floor area or an Opening's width does too.
  const isShowingUnmeasured = unmeasuredByRoom.some(
    ({ isFloorAreaUnmeasured, isOpeningWidthUnmeasured, isFixtureEdgeLengthUnmeasured }, roomIndex) =>
      isFloorAreaUnmeasured ||
      isOpeningWidthUnmeasured.includes(true) ||
      isFixtureEdgeLengthUnmeasured.some((isUnmeasured, i) => isUnmeasured && fixtureEdgesByRoom[roomIndex]?.[i]?.[0])
  )
  const metreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // To 0.1 m², as the Tolerance along a Room's edges makes a second decimal noise.
  const squareMetreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 self-stretch p-4">
      <div className="[container-type:size] flex min-h-0 w-full flex-1 items-center justify-center">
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
            {storey.rooms.map(room => (
              <polygon key={room.id} points={room.footprint.map(svgPoint).join(' ')} className="fill-muted" />
            ))}
            {boxes?.map(({ corners, bottom, conflicts }, i) => (
              <PlanOutline key={i} corners={corners} isDashed={bottom > 0} isFitting={conflicts.length === 0} />
            ))}
            {storey.rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind !== 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
            {storey.rooms.map((room, roomIndex) => {
              const stretches = stretchesByRoom[roomIndex] ?? []
              return (
                <g key={room.id}>
                  {segmentsOf(room.footprint).flatMap((edge, i) => {
                    const isBroken = room.openings.some(opening => 'edge' in opening && opening.edge === i)
                    return (isBroken ? (stretches[i] ?? []) : [edge]).map(([from, to], j) => (
                      <PlanLine key={`${i}-${j}`} from={from} to={to} isHeavy={room.edges[i]?.kind !== 'open'} />
                    ))
                  })}
                  {room.openings.map((opening, i) => (
                    <OpeningSymbol key={i} rooms={storey.rooms} room={room} opening={opening} />
                  ))}
                </g>
              )
            })}
            {storey.rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind === 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
          </svg>
          {storey.rooms.flatMap((room, roomIndex) =>
            segmentsOf(room.footprint).flatMap((edge, i) => [
              <Length
                key={`${room.id}-${i}`}
                bounds={bounds}
                segment={edge}
                linesInward={0}
                metreFormat={metreFormat}
                isUnmeasured={unmeasuredByRoom[roomIndex]?.isEdgeLengthUnmeasured}
              />,
              ...room.openings.flatMap((opening, j) =>
                'edge' in opening && opening.edge === i
                  ? [
                      <Length
                        key={`${room.id}-${i}-${j}`}
                        bounds={bounds}
                        segment={[pointAlong(edge, opening.offset), pointAlong(edge, opening.offset + opening.width)]}
                        linesInward={1}
                        metreFormat={metreFormat}
                        isUnmeasured={unmeasuredByRoom[roomIndex]?.isOpeningWidthUnmeasured[j]}
                      />
                    ]
                  : []
              )
            ])
          )}
          {storey.rooms.flatMap((room, roomIndex) =>
            (stretchesByRoom[roomIndex] ?? []).flatMap((stretches, i) =>
              stretches.map((stretch, j) => (
                <Length
                  key={`${room.id}-${i}-${j}`}
                  bounds={bounds}
                  segment={stretch}
                  linesInward={1}
                  metreFormat={metreFormat}
                  isUnmeasured={unmeasuredByRoom[roomIndex]?.isStretchLengthUnmeasured[i]?.[j]}
                />
              ))
            )
          )}
          {storey.rooms.flatMap((room, roomIndex) =>
            (fixtureEdgesByRoom[roomIndex] ?? []).flatMap((edges, i) =>
              edges.map((edge, j) => (
                <Length
                  key={`${room.id}-${i}-${j}`}
                  bounds={bounds}
                  segment={edge}
                  linesInward={0}
                  metreFormat={metreFormat}
                  isUnmeasured={unmeasuredByRoom[roomIndex]?.isFixtureEdgeLengthUnmeasured[i]}
                />
              ))
            )
          )}
          {storey.rooms.map((room, roomIndex) => {
            const floorArea = m.floorArea({ area: squareMetreFormat.format(floorAreaOf(room) / 1_000_000) })
            const [x, y] = polylabel(
              [room.footprint, ...room.fixtures.filter(isCoveringFloor).map(({ outline }) => outline)],
              labelPrecision
            )
            return (
              <div
                key={room.id}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap"
                style={placedAt(bounds, [x, y])}
              >
                <Link
                  to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
                  params={{ homeSlug, storeySlug: storey.slug, roomSlug: room.slug }}
                  search={{ furnishing: boxes ? room.furnishings[0]?.slug : undefined }}
                  className="text-sm font-medium underline underline-offset-4"
                >
                  {room.name}
                </Link>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {unmeasuredByRoom[roomIndex]?.isFloorAreaUnmeasured
                    ? m.unmeasuredSize({ size: floorArea })
                    : floorArea}
                </span>
              </div>
            )
          })}
        </div>
      </div>
      {isShowingUnmeasured && <p className="text-center text-xs text-muted-foreground">{m.unmeasuredLegend()}</p>}
    </div>
  )
}
