import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlanView } from './-plan-view.tsx'
import { PlaceBreadcrumb } from '../-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'
import { SwitchTrack } from '../-switch-track.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/** `plan` shows the Storey's Plan; without it, or with any other value, the page shows the Storey in 3D. */
const searchSchema = z.object({ view: z.literal('plan').optional().catch(undefined) })

/**
 * Links between the Storey in 3D and its Plan, the one shown marked as the current page. A `view` the page ignores
 * never reaches it: the router redirects to the URL without it.
 */
const ViewSwitch = () => (
  <SwitchTrack label={m.view()}>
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
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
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
        hasRooms ? (
          view === 'plan' ? (
            <PlanView homeSlug={home.slug} storey={storey} />
          ) : (
            <SurfacesView surfaces={storey.rooms.flatMap(surfacesOf)} />
          )
        ) : (
          <EmptyMessage>{m.noRooms()}</EmptyMessage>
        )
      }
    >
      {hasRooms && <ViewSwitch />}
      <LinkList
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
