/* oxlint-disable max-lines, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- PROTOTYPE: a Room picked by pointer only; the spec needs a keyboard way. */
import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { useVariant } from '@/components/prototype-variant.tsx'
import {
  type BoxesWithConflicts,
  type Fixture,
  fixtureEdgesShowingLength,
  floorAreaOf,
  isCoveringFloor,
  leavesFromAbove,
  type Storey,
  stretchesOf,
  unmeasuredSizesOf
} from '@/domain/index.ts'
import { pointAlong, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { ViewControls } from '../-view-controls.tsx'
import { OpeningSymbol } from './-opening-symbol.tsx'
import { ChainLabels, ChainLines, type ChainMode } from './-plan-chains.tsx'
import { isInsidePolygon, Length, placedAt, useLabelCollisions } from './-plan-labels.tsx'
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
    <polygon points={fixture.outline.map(svgPoint).join(' ')} style={{ fill: 'var(--plan-line)' }} />
  ) : fixture.kind === 'stair' || fixture.kind === 'plinth' ? (
    <polygon
      points={fixture.outline.map(svgPoint).join(' ')}
      vectorEffect="non-scaling-stroke"
      className="plan-fixture"
    />
  ) : (
    <PlanOutline corners={fixture.outline} isDashed={fixture.kind === 'beam'} />
  )

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
  /** PROTOTYPE: the Pieces of each Room's first Furnishing, on a furnished Plan, as #280 will draw them. */
  readonly pieces?: BoxesWithConflicts | undefined
  /** PROTOTYPE: switches laid over the view. */
  readonly controls?: ReactNode
}

/** PROTOTYPE: how many screen pixels a millimetre of the Plan takes, as laid out now. */
const usePxPerMm = (frame: React.RefObject<HTMLElement | null>, width: number): number => {
  const [pxPerMm, setPxPerMm] = useState(0)
  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return () => {}
    const measure = () => setPxPerMm(element.getBoundingClientRect().width / width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [frame, width])
  return pxPerMm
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
 * The Plan, every Leaf included, fits the space beside or below the page's heading.
 */
export const PlanView = ({ homeSlug, storey, pieces, controls }: PlanViewProps) => {
  const variant = useVariant()
  const chainModes: Partial<Record<string, ChainMode>> = { '3': 'full', '4': 'outline', '5': 'overall' }
  const chainMode = chainModes[variant]
  const isChains = chainMode !== undefined
  // Room for the chains outside the Plan: three levels on every side, two, or one below and to the right.
  const chainPadding: Record<ChainMode, string> = {
    full: 'px-16 pt-32 pb-14 md:px-20 md:pt-32 md:pb-20',
    outline: 'px-12 pt-28 pb-12 md:px-16 md:pt-28 md:pb-16',
    overall: 'pt-14 pr-12 pb-12 pl-4 md:pr-14 md:pb-14 md:pl-8'
  }
  const frame = useRef<HTMLDivElement>(null)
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
  const pxPerMm = usePxPerMm(frame, width)
  useLabelCollisions(frame, true)
  // PROTOTYPE, variant 3: a Room's inside sizes show while the pointer is over it, or after a click or tap on it, which
  // holds them until the next click outside it; the chains outside show the rest.
  const [hoveredRoom, setHoveredRoom] = useState<string>()
  const [pinnedRoom, setPinnedRoom] = useState<string>()
  const activeRoom = pinnedRoom ?? hoveredRoom
  const isShowingLengths = (roomId: string): boolean => !isChains || roomId === activeRoom
  const roomAt = (event: React.PointerEvent | React.MouseEvent): string | undefined => {
    const rect = event.currentTarget.getBoundingClientRect()
    const point: [number, number] = [
      left + ((event.clientX - rect.left) / rect.width) * width,
      top - ((event.clientY - rect.top) / rect.height) * height
    ]
    return storey.rooms.find(room => isInsidePolygon(point, room.footprint))?.id
  }
  const stretchesByRoom = storey.rooms.map(stretchesOf)
  const unmeasuredByRoom = storey.rooms.map(unmeasuredSizesOf)
  const metreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // To 0.1 m², as the Tolerance along a Room's edges makes a second decimal noise.
  const squareMetreFormat = new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <ViewControls>{controls}</ViewControls>
      <div className={`flex min-h-0 min-w-0 flex-1 ${chainMode ? chainPadding[chainMode] : 'px-4 pt-14 pb-4 md:px-8'}`}>
        <div className="[container-type:size] flex size-full items-center justify-center">
          {/* As wide as the space allows at the Plan's proportions, so the names and lengths laid over it by percentage
            land where the SVG draws their Rooms and edges. */}
          <div
            ref={frame}
            className={`relative ${isChains && hoveredRoom ? 'cursor-pointer' : ''}`}
            onPointerMove={isChains ? event => setHoveredRoom(roomAt(event)) : undefined}
            onPointerLeave={isChains ? () => setHoveredRoom(undefined) : undefined}
            onClick={
              isChains
                ? event => {
                    if (event.target instanceof Element && event.target.closest('a')) return
                    const room = roomAt(event)
                    setPinnedRoom(pinned => (pinned === room ? undefined : room))
                  }
                : undefined
            }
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
                <polygon
                  key={room.id}
                  points={room.footprint.map(svgPoint).join(' ')}
                  style={{ fill: room.id === activeRoom ? 'var(--plan-room-active)' : 'var(--plan-room)' }}
                />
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
              {pieces?.boxes.map((box, i) => (
                <polygon
                  key={`piece-${i}`}
                  points={box.corners.map(svgPoint).join(' ')}
                  vectorEffect="non-scaling-stroke"
                  className={`${(pieces.conflicts[i] ?? []).length > 0 ? 'plan-conflict' : 'plan-piece'} ${box.bottom > 0 ? 'plan-dashed' : ''}`}
                />
              ))}
              {isChains && (
                <ChainLines
                  storey={storey}
                  bounds={bounds}
                  pxPerMm={pxPerMm}
                  metreFormat={metreFormat}
                  unmeasuredByRoom={unmeasuredByRoom}
                  stretchesByRoom={stretchesByRoom}
                  mode={chainMode ?? 'full'}
                />
              )}
              {storey.rooms.flatMap(room =>
                room.fixtures
                  .filter(({ kind }) => kind === 'beam')
                  .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
              )}
            </svg>
            {storey.rooms.flatMap((room, roomIndex) =>
              !isShowingLengths(room.id)
                ? []
                : segmentsOf(room.footprint).flatMap((edge, i) => {
                    const edgeKey = `${room.id}-${i}`
                    const isBroken = room.openings.some(opening => 'edge' in opening && opening.edge === i)
                    return [
                      <Length
                        key={edgeKey}
                        bounds={bounds}
                        segment={edge}
                        role={isBroken ? { kind: 'whole', edge: edgeKey } : { kind: 'edge' }}
                        metreFormat={metreFormat}
                        isUnmeasured={unmeasuredByRoom[roomIndex]?.isEdgeLengthUnmeasured}
                      />,
                      ...room.openings.flatMap((opening, j) =>
                        'edge' in opening && opening.edge === i
                          ? [
                              <Length
                                key={`${edgeKey}-o${j}`}
                                bounds={bounds}
                                segment={[
                                  pointAlong(edge, opening.offset),
                                  pointAlong(edge, opening.offset + opening.width)
                                ]}
                                role={{ kind: 'part', edge: edgeKey }}
                                metreFormat={metreFormat}
                                isUnmeasured={unmeasuredByRoom[roomIndex]?.isOpeningWidthUnmeasured[j]}
                              />
                            ]
                          : []
                      ),
                      ...(stretchesByRoom[roomIndex]?.[i] ?? []).map((stretch, j) => (
                        <Length
                          key={`${edgeKey}-s${j}`}
                          bounds={bounds}
                          segment={stretch}
                          role={{ kind: 'part', edge: edgeKey }}
                          metreFormat={metreFormat}
                          isUnmeasured={unmeasuredByRoom[roomIndex]?.isStretchLengthUnmeasured[i]?.[j]}
                        />
                      ))
                    ]
                  })
            )}
            {storey.rooms.flatMap((room, roomIndex) =>
              !isShowingLengths(room.id)
                ? []
                : fixtureEdgesShowingLength(room).flatMap((edges, i) =>
                    edges.map((edge, j) => (
                      <Length
                        key={`${room.id}-f${i}-${j}`}
                        bounds={bounds}
                        segment={edge}
                        role={{ kind: 'fixture' }}
                        metreFormat={metreFormat}
                        isUnmeasured={unmeasuredByRoom[roomIndex]?.isFixtureEdgeLengthUnmeasured[i]}
                      />
                    ))
                  )
            )}
            {isChains && (
              <ChainLabels
                storey={storey}
                bounds={bounds}
                pxPerMm={pxPerMm}
                metreFormat={metreFormat}
                unmeasuredByRoom={unmeasuredByRoom}
                stretchesByRoom={stretchesByRoom}
                mode={chainMode ?? 'full'}
              />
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
                  data-name
                  className="plan-knockout absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center whitespace-nowrap"
                  style={placedAt(bounds, [x, y])}
                >
                  <Link
                    to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
                    params={{ homeSlug, storeySlug: storey.slug, roomSlug: room.slug }}
                    search={{ furnishing: pieces ? room.furnishings[0]?.slug : undefined }}
                    className="plan-name text-sm font-medium underline underline-offset-4"
                  >
                    {room.name}
                  </Link>
                  <span className="plan-label text-xs tabular-nums">
                    {unmeasuredByRoom[roomIndex]?.isFloorAreaUnmeasured
                      ? m.unmeasuredSize({ size: floorArea })
                      : floorArea}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
