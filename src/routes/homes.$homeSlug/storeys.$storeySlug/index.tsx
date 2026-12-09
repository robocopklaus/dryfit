import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import polylabel from 'polylabel'
import { z } from 'zod'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { surfacesOf, type Storey } from '@/domain/index.ts'
import { segmentsOf } from '@/lib/geometry/index.ts'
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

interface PlanViewProps {
  readonly homeSlug: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
}

/** How close, in millimetres, a Room's name comes to the point of its Footprint farthest from its edges. */
const labelPrecision = 10

/**
 * The Storey's Plan: the Footprints of its Rooms in place, seen from above, each Wall a heavy line and each Open edge a
 * thin one, both as wide on screen at any scale. Each Room's name links to its page, keeps its size on screen like the
 * lettering on a plan, and sits at the point of its Footprint farthest from its edges, so inside even an L-shaped Room.
 * The Plan fits the space beside or below the page's heading.
 */
const PlanView = ({ homeSlug, storey }: PlanViewProps) => {
  const corners = storey.rooms.flatMap(({ footprint }) => footprint)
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
              <g key={room.id}>
                <polygon points={room.footprint.map(([x, y]) => `${x},${-y}`).join(' ')} className="fill-muted" />
                {segmentsOf(room.footprint).map(([[ax, ay], [bx, by]], i) => (
                  <line
                    key={i}
                    x1={ax}
                    y1={-ay}
                    x2={bx}
                    y2={-by}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="square"
                    className={`stroke-foreground ${room.edges[i]?.kind === 'open' ? 'stroke-1' : 'stroke-3'}`}
                  />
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
