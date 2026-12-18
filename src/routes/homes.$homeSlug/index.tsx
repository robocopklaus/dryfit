import { Link, createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { groundOf, surfacesInHome, type Storey } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from './-place-page.tsx'
import { SurfacesView } from './-surfaces-view.tsx'
import { SwitchTrack } from './-switch-track.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')

/** The slug of the Storey above which the Home is cut away; without it the page shows every Storey. */
const searchSchema = z.object({ upTo: z.string().optional() })

interface CutAwayProps {
  /** At least two Storeys, highest first. */
  readonly storeys: Storey[]
}

/**
 * Links that cut the Home away above a Storey, highest first, as the Storeys stand in the Home, the one shown marked as
 * the current page. Cut away above the highest Storey, the Home shows whole, so its link drops `upTo`.
 */
const CutAway = ({ storeys }: CutAwayProps) => (
  <SwitchTrack label={m.showStoreysUpTo()} isVertical>
    {storeys.map((storey, i) => (
      <Link
        key={storey.id}
        from={Route.fullPath}
        to="."
        search={{ upTo: i === 0 ? undefined : storey.slug }}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm', className: 'justify-start' })}
      >
        {storey.name}
      </Link>
    ))}
  </SwitchTrack>
)

/**
 * The Home's Rooms together in 3D, each Storey raised to its elevation, cut away above the Storey `upTo` names, standing
 * in the ground at its Ground level, which every cut shows. The camera frames the whole Home without the ground, so
 * cutting it away leaves the camera where it was. A link leads to each Storey.
 */
const HomePage = () => {
  const home = homeRoute.useLoaderData()
  const { upTo } = Route.useSearch()
  const hasRooms = home.storeys.some(({ rooms }) => rooms.length > 0)
  // Loaded lowest first, so a Storey's index counts the Storeys below it.
  const upToIndex = home.storeys.findIndex(({ slug }) => slug === upTo)
  const shown = upToIndex === -1 ? home.storeys : home.storeys.slice(0, upToIndex + 1)
  // As the Storeys stand in the Home.
  const highestFirst = home.storeys.toReversed()
  return (
    <PlacePage
      heading={home.name}
      breadcrumb={<PlaceBreadcrumb home={home} />}
      view={
        home.storeys.length === 0 ? (
          <EmptyMessage>{m.noStoreys()}</EmptyMessage>
        ) : (
          hasRooms && (
            <SurfacesView
              surfaces={[...shown.flatMap(surfacesInHome), ...groundOf(home)]}
              framed={home.storeys.flatMap(surfacesInHome)}
            />
          )
        )
      }
    >
      <div className="flex items-start gap-4">
        <LinkList
          links={highestFirst.map(storey => (
            <Link
              key={storey.id}
              to="/homes/$homeSlug/storeys/$storeySlug"
              params={{ homeSlug: home.slug, storeySlug: storey.slug }}
            >
              {storey.name}
            </Link>
          ))}
        />
        {hasRooms && home.storeys.length > 1 && <CutAway storeys={highestFirst} />}
      </div>
    </PlacePage>
  )
}

export const Route = createFileRoute('/homes/$homeSlug/')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { upTo } }) => ({ upTo }),
  /**
   * Only a Storey below the highest cuts the Home away, so the page drops any other `upTo` from its URL, as it shows
   * every Storey then, and its link to the whole Home is marked as the current page.
   */
  loader: async ({ params, deps: { upTo }, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    if (upTo !== undefined && !home?.storeys.slice(0, -1).some(({ slug }) => slug === upTo))
      redirect({ to: '/homes/$homeSlug', params, throw: true })
  },
  component: HomePage
})
