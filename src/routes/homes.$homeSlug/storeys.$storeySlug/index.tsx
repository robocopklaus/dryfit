import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { z } from 'zod'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import {
  counterpartOf,
  leafFromAbove,
  type LeafFromAbove,
  type Opening,
  type Room,
  surfacesOf,
  type Storey,
  type WallOpening
} from '@/domain/index.ts'
import { fromFrameOf, inFrameOf, type Point, pointAlong, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/** `plan` shows the Storey's Plan; without it, or with any other value, the page shows the Storey in 3D. */
const searchSchema = z.object({ view: z.literal('plan').optional().catch(undefined) })

/**
 * Links between the Storey in 3D and its Plan, the one shown marked as the current page. A `view` the page ignores
 * never reaches it: the router redirects to the URL without it.
 */
const ViewSwitch = () => (
  <nav aria-label={m.view()} className="flex w-fit gap-1 rounded-lg border bg-background p-1">
    {[
      { view: undefined, label: m.threeD() },
      { view: 'plan' as const, label: m.plan() }
    ].map(({ view, label }) => (
      <Link
        key={label}
        from={Route.fullPath}
        to="."
        search={{ view }}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        activeProps={{ className: 'bg-muted' }}
      >
        {label}
      </Link>
    ))}
  </nav>
)

/** Where the SVG draws a point of the Plan: SVG counts y downward, the Plan upward, so y is negated. */
const svgPoint = ([x, y]: Point): string => `${x},${-y}`

interface PlanLineProps {
  readonly from: Point
  readonly to: Point
  /** A Wall's line is heavy, any other thin. */
  readonly isHeavy?: boolean
}

/** A line of the Plan, as wide on screen at any scale. */
const PlanLine = ({ from: [ax, ay], to: [bx, by], isHeavy = false }: PlanLineProps) => (
  <line
    x1={ax}
    y1={-ay}
    x2={bx}
    y2={-by}
    vectorEffect="non-scaling-stroke"
    strokeLinecap="square"
    className={`stroke-foreground ${isHeavy ? 'stroke-3' : 'stroke-1'}`}
  />
)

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

/**
 * A hinged Door's Leaf standing open, with a quarter arc from its open end to its closed end. The arc turns
 * counterclockwise in the Plan where it turns clockwise on screen, as y is negated: SVG's sweep flag 1.
 */
const LeafSymbol = ({ hinge, open, closed }: LeafFromAbove) => {
  const [[hx, hy], [ox, oy], [cx, cy]] = [hinge, open, closed]
  const radius = segmentLength([hinge, open])
  const sweep = (ox - hx) * (cy - hy) - (oy - hy) * (cx - hx) > 0 ? 1 : 0
  return (
    <>
      <PlanLine from={hinge} to={open} />
      <path
        d={`M ${svgPoint(open)} A ${radius} ${radius} 0 0 ${sweep} ${svgPoint(closed)}`}
        vectorEffect="non-scaling-stroke"
        className="fill-none stroke-foreground stroke-1"
      />
    </>
  )
}

/** How far apart a Window's two lines lie, and how far inside its Room a sliding Door's Leaf, in millimetres. */
const symbolDepth = 100
/** How far a sliding Door's Leaf overhangs its break at each side, in millimetres. */
const leafOverhang = 50

interface OpeningSymbolProps {
  /** The Rooms of the Storey. */
  readonly rooms: Room[]
  readonly room: Room
  readonly opening: Opening
}

/**
 * The symbol of an Opening of the Room, drawn once for a pair. A roof Window shows its outline in thin dashes, and a
 * Passage nothing but its break. A hinged Door's Leaf stands open on its own Wall line, drawn by the copy whose Leaf
 * swings into its own Room. A Window shows two thin lines and a sliding Door's Leaf one, overhanging its break: of a
 * pair midway between the two Wall lines, drawn by the copy in the Room listed first; otherwise a Window's on its Wall
 * line and a sliding Door's Leaf inside its Room.
 */
const OpeningSymbol = ({ rooms, room, opening }: OpeningSymbolProps) => {
  if ('face' in opening)
    return (
      <polygon
        points={opening.corners.map(svgPoint).join(' ')}
        vectorEffect="non-scaling-stroke"
        strokeDasharray="4 3"
        className="fill-none stroke-foreground stroke-1"
      />
    )
  const wall = segmentsOf(room.footprint)[opening.edge]
  if (!wall || opening.kind === 'passage') return null
  const counterpart = counterpartOf(rooms, room, opening)
  if (opening.kind === 'door' && opening.leaf.kind === 'hinged') {
    const leaf = leafFromAbove(room, opening)
    return leaf && !(counterpart && opening.leaf.swing === 'out') ? <LeafSymbol {...leaf} /> : null
  }
  if (counterpart && rooms.indexOf(counterpart.room) < rooms.indexOf(room)) return null
  const { offset, width } = opening
  // How far out of the Room the other copy lies, measured at its middle.
  const midway =
    counterpart &&
    inFrameOf(wall)(pointAlong(counterpart.wall, counterpart.opening.offset + counterpart.opening.width / 2))[1] / 2
  const toPlan = fromFrameOf(wall)
  const lineAt = (across: number, overhang = 0) => (
    <PlanLine from={toPlan([offset - overhang, across])} to={toPlan([offset + width + overhang, across])} />
  )
  if (opening.kind === 'window')
    return (
      <>
        {lineAt((midway ?? 0) - symbolDepth / 2)}
        {lineAt((midway ?? 0) + symbolDepth / 2)}
      </>
    )
  return lineAt(midway ?? -symbolDepth, leafOverhang)
}

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
}

/** How close, in millimetres, a Room's name comes to the point of its Footprint farthest from its edges. */
const labelPrecision = 10

/**
 * The Storey's Plan: the Footprints of its Rooms in place, seen from above, each Wall a heavy line broken by its
 * Openings and each Open edge a thin one, all as wide on screen at any scale, with each Opening's symbol. Every Room's
 * lines lie above every Footprint, so a neighbour's Footprint hides none of them. Each Room's name links to its page, keeps its size on screen like the
 * lettering on a plan, and sits at the point of its Footprint farthest from its edges, so inside even an L-shaped Room.
 * The Plan, every Leaf included, fits the space beside or below the page's heading.
 */
const PlanView = ({ homeSlug, storey }: PlanViewProps) => {
  // A Leaf swinging out of its Room may reach beyond every Footprint.
  const corners = storey.rooms.flatMap(room => [
    ...room.footprint,
    ...room.openings.map(opening => leafFromAbove(room, opening)?.open).filter(point => point !== undefined)
  ])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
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
          </svg>
          {storey.rooms.map(room => {
            const [x, y] = polylabel([room.footprint], labelPrecision)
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

/**
 * The Storey's Rooms together, each in its place, as they share the Storey's frame: in 3D, or as its Plan. A link
 * leads to each Room.
 */
const StoreyPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const { view } = Route.useSearch()
  const hasRooms = storey.rooms.length > 0
  return (
    <PlacePage
      heading={storey.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} />}
      view={
        hasRooms &&
        (view === 'plan' ? (
          <PlanView homeSlug={home.slug} storey={storey} />
        ) : (
          <SurfacesView surfaces={storey.rooms.flatMap(surfacesOf)} />
        ))
      }
    >
      {hasRooms && <ViewSwitch />}
      <LinkList
        emptyMessage={m.noRooms()}
        links={storey.rooms.map(room => (
          <Link
            key={room.id}
            to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
            params={{ homeSlug: home.slug, storeySlug: storey.slug, roomSlug: room.slug }}
          >
            {room.name}
          </Link>
        ))}
      />
    </PlacePage>
  )
}

export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/')({
  validateSearch: searchSchema,
  component: StoreyPage
})
