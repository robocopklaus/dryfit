import { Link, createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { boxesOfFirstFurnishings, type Storey, surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { Pieces } from './-pieces.tsx'
import { PlanView } from './-plan-view.tsx'
import { PlaceBreadcrumb } from '../-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'
import { SwitchTrack } from '../-switch-track.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/**
 * `view` `plan` shows the Storey's Plan; without it, or with any other value, the page shows the Storey in 3D.
 * `furnished` `true` shows each Room with its first Furnishing; without it, or with any other value, every Room empty.
 */
const searchSchema = z.object({
  view: z.literal('plan').optional().catch(undefined),
  furnished: z.literal('true').optional().catch(undefined)
})

/** Whether a Room of the Storey has a Furnishing, so the Storey shows furnished otherwise than empty. */
const hasFurnishing = ({ rooms }: Storey): boolean => rooms.some(({ furnishings }) => furnishings.length > 0)

/**
 * Links between the Storey in 3D and its Plan, the one shown marked as the current page, each keeping `furnished`. A
 * `view` the page ignores never reaches it: the router redirects to the URL without it.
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
        search={previous => ({ ...previous, view })}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
)

/**
 * Links between the Storey empty and furnished, the one shown marked as the current page, each keeping `view`. A
 * `furnished` the page ignores never reaches it: the router redirects to the URL without it.
 */
const FurnishedSwitch = () => (
  <SwitchTrack label={m.furnishing()}>
    {[
      { furnished: undefined, label: m.empty() },
      { furnished: 'true' as const, label: m.furnished() }
    ].map(({ furnished, label }) => (
      <Link
        key={label}
        from={Route.fullPath}
        to="."
        search={previous => ({ ...previous, furnished })}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
)

/**
 * The Storey's Rooms together, each in its place, as they share the Storey's frame: in 3D, or as its Plan, and empty, or
 * in 3D each with the Pieces of its first Furnishing. A link leads to each Room, furnished with the Furnishing the
 * Storey shows it with.
 */
const StoreyPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const { view, furnished } = Route.useSearch()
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
            <SurfacesView surfaces={storey.rooms.flatMap(surfacesOf)}>
              {furnished && <Pieces homeSlug={home.slug} {...boxesOfFirstFurnishings(storey, home.products)} />}
            </SurfacesView>
          )
        ) : (
          <EmptyMessage>{m.noRooms()}</EmptyMessage>
        )
      }
    >
      {hasRooms && (
        <div className="flex flex-wrap gap-2">
          <ViewSwitch />
          {hasFurnishing(storey) && <FurnishedSwitch />}
        </div>
      )}
      <LinkList
        links={storey.rooms.map(room => (
          <Link
            key={room.id}
            to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
            params={{ homeSlug: home.slug, storeySlug: storey.slug, roomSlug: room.slug }}
            search={{ furnishing: furnished ? room.furnishings[0]?.slug : undefined }}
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
  loaderDeps: ({ search: { furnished } }) => ({ furnished }),
  /** A Storey whose Rooms have no Furnishing shows furnished as empty, so the page drops `furnished` from its URL. */
  loader: async ({ params, deps: { furnished }, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    if (furnished && storey && !hasFurnishing(storey))
      redirect({
        to: '/homes/$homeSlug/storeys/$storeySlug',
        params,
        search: previous => ({ ...previous, furnished: undefined }),
        throw: true
      })
  },
  component: StoreyPage
})
