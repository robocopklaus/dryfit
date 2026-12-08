import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { z } from 'zod'
import { LinkList } from '@/components/link-list.tsx'
import { PlaceBreadcrumb } from '@/components/place-breadcrumb.tsx'
import { PlacePage } from '@/components/place-page.tsx'
import { PlanView } from '@/components/plan-view.tsx'
import { SurfacesView } from '@/components/surfaces-view.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'

const homeRoute = getRouteApi('/homes/$homeId')
const storeyRoute = getRouteApi('/homes/$homeId/storeys/$storeyId')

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
          <PlanView homeId={home.id} storey={storey} />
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
            to="/homes/$homeId/storeys/$storeyId/rooms/$roomId"
            params={{ homeId: home.id, storeyId: storey.id, roomId: room.id }}
          >
            {room.name}
          </Link>
        ))}
      />
    </PlacePage>
  )
}

export const Route = createFileRoute('/homes/$homeId/storeys/$storeyId/')({
  validateSearch: searchSchema,
  component: StoreyPage
})
