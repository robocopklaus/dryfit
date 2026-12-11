import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { type Fixture, leafFromAbove, type Storey, type WallOpening } from '@/domain/index.ts'
import { fromFrameOf, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { OpeningSymbol } from './-opening-symbol.tsx'
import { PlanLine, PlanOutline, svgPoint } from './-plan-line.tsx'

/** The stretches of an edge, by their distance from its start, that none of the Openings in its Wall breaks. */
const unbrokenStretches = (length: number, openings: WallOpening[]): [number, number][] => {
  const stretches: [number, number][] = []
  let from = 0
  for (const { offset, width } of openings.toSorted((a, b) => a.offset - b.offset)) {
    if (offset > from) stretches.push([from, offset])
    from = Math.max(from, offset + width)
  }
  if (from < length) stretches.push([from, length])
  return stretches
}

/** A chimney or a column: solid from the Floor to the Ceiling, so the Plan cuts it as it does a Wall. */
const isCut = ({ kind }: Fixture): boolean => kind === 'chimney' || kind === 'column'

/**
 * A Fixture seen from above: a chimney or a column filled like a Wall, as a cut part is in a plan, a Stair a thin
 * outline, as it can be walked on, and a Beam a thin dashed one, as it leaves the space beneath it free. The Plan does
 * not know which way a Stair leads.
 */
const FixtureSymbol = (fixture: Fixture) =>
  isCut(fixture) ? (
    <polygon points={fixture.outline.map(svgPoint).join(' ')} className="fill-foreground" />
  ) : (
    <PlanOutline corners={fixture.outline} isDashed={fixture.kind === 'beam'} />
  )

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
}

/**
 * How close, in millimetres, a Room's name comes to the point of its Footprint farthest from its edges and its chimneys
 * and columns.
 */
const labelPrecision = 10

/**
 * The Storey's Plan: the Footprints of its Rooms and their Fixtures in place, seen from above, each Wall a heavy line
 * broken by its Openings and each Open edge a thin one, all as wide on screen at any scale, with each Opening's and each
 * Fixture's symbol. Every Room's lines lie above every Footprint, so a neighbour's Footprint hides none of them, and
 * every Beam above all else. Each Room's name links to its page, keeps its size on screen like the lettering on a plan,
 * and sits at the point of its Footprint farthest from its edges and its chimneys and columns, so inside even an
 * L-shaped Room and beside a column in its middle; a Stair or a Beam does not push it aside, so a stairwell a Stair
 * fills still shows its name. The Plan, every Leaf included, fits the space beside or below the page's heading.
 */
export const PlanView = ({ homeSlug, storey }: PlanViewProps) => {
  // A Leaf swinging out of its Room may reach beyond every Footprint.
  const points = storey.rooms.flatMap(room => [
    ...room.footprint,
    ...room.openings.map(opening => leafFromAbove(room, opening)?.open).filter(point => point !== undefined)
  ])
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.max(...ys)
  const width = Math.max(...xs) - left
  const height = top - Math.min(...ys)
  return (
    <div className="min-h-0 min-w-0 flex-1 self-stretch p-4">
      <div className="[container-type:size] flex size-full items-center justify-center">
        {/* As wide as the space allows at the Plan's proportions, so the names laid over it by percentage land where
            the SVG draws their Rooms. */}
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
            {storey.rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind !== 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
            {storey.rooms.map(room => (
              <g key={room.id}>
                {segmentsOf(room.footprint).flatMap((edge, i) => {
                  const isWall = room.edges[i]?.kind !== 'open'
                  const toPlan = fromFrameOf(edge)
                  const openings = room.openings.filter(
                    (opening): opening is WallOpening => 'edge' in opening && opening.edge === i
                  )
                  return unbrokenStretches(segmentLength(edge), isWall ? openings : []).map(([from, to]) => (
                    <PlanLine key={`${i}-${from}`} from={toPlan([from, 0])} to={toPlan([to, 0])} isHeavy={isWall} />
                  ))
                })}
                {room.openings.map((opening, i) => (
                  <OpeningSymbol key={i} rooms={storey.rooms} room={room} opening={opening} />
                ))}
              </g>
            ))}
            {storey.rooms.flatMap(room =>
              room.fixtures
                .filter(({ kind }) => kind === 'beam')
                .map((fixture, i) => <FixtureSymbol key={`${room.id}-${i}`} {...fixture} />)
            )}
          </svg>
          {storey.rooms.map(room => {
            const [x, y] = polylabel(
              [room.footprint, ...room.fixtures.filter(isCut).map(({ outline }) => outline)],
              labelPrecision
            )
            return (
              <Link
                key={room.id}
                to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
                params={{ homeSlug, storeySlug: storey.slug, roomSlug: room.slug }}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-sm font-medium whitespace-nowrap underline underline-offset-4"
                style={{ left: `${((x - left) / width) * 100}%`, top: `${((top - y) / height) * 100}%` }}
              >
                {room.name}
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
