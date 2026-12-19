import { Link, createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { LinkList } from '@/components/link-list.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import {
  boxesOfFirstFurnishings,
  groundOf,
  hasFurnishing,
  type SavedProduct,
  surfacesInHome,
  type Storey
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { Pieces } from './-pieces.tsx'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from './-place-page.tsx'
import { SurfacesView } from './-surfaces-view.tsx'
import { SwitchTrack } from './-switch-track.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')

/**
 * The slug of the Storey above which the Home is cut away; without it the page shows every Storey. PROTOTYPE:
 * `furnished` `true` shows each Room with its first Furnishing, as #279 will.
 */
const searchSchema = z.object({
  upTo: z.string().optional(),
  furnished: z.literal('true').optional().catch(undefined)
})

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
        search={previous => ({ ...previous, upTo: i === 0 ? undefined : storey.slug })}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm', className: 'justify-start' })}
      >
        {storey.name}
      </Link>
    ))}
  </SwitchTrack>
)

/** PROTOTYPE: links between the Home empty and furnished, each keeping `upTo`, as #279 will add them. */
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

/** PROTOTYPE: the Storey's first Furnishings raised by its elevation, as #279's domain function will give them. */
const boxesInHome = (storey: Storey, products: SavedProduct[]) => {
  const { boxes, conflicts } = boxesOfFirstFurnishings(storey, products)
  return {
    boxes: boxes.map(box => ({ ...box, bottom: box.bottom + storey.elevation, top: box.top + storey.elevation })),
    conflicts
  }
}

/**
 * The Home's Rooms together in 3D, each Storey raised to its elevation, cut away above the Storey `upTo` names, standing
 * in the ground at its Ground level, which every cut shows. The camera frames the whole Home without the ground, so
 * cutting it away leaves the camera where it was. A link leads to each Storey.
 */
const HomePage = () => {
  const home = homeRoute.useLoaderData()
  const { upTo, furnished } = Route.useSearch()
  const hasRooms = home.storeys.some(({ rooms }) => rooms.length > 0)
  // Loaded lowest first, so a Storey's index counts the Storeys below it.
  const upToIndex = home.storeys.findIndex(({ slug }) => slug === upTo)
  const shown = upToIndex === -1 ? home.storeys : home.storeys.slice(0, upToIndex + 1)
  // As the Storeys stand in the Home.
  const highestFirst = home.storeys.toReversed()
  const pieces = shown.map(storey => boxesInHome(storey, home.products))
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
              controls={
                <>
                  {home.storeys.length > 1 && <CutAway storeys={highestFirst} />}
                  {hasFurnishing(home.storeys.flatMap(({ rooms }) => rooms)) && <FurnishedSwitch />}
                </>
              }
            >
              {furnished && (
                <Pieces
                  homeSlug={home.slug}
                  boxes={pieces.flatMap(({ boxes }) => boxes)}
                  conflicts={pieces.flatMap(({ conflicts }) => conflicts)}
                />
              )}
            </SurfacesView>
          )
        )
      }
    >
      <LinkList
        links={highestFirst.map(storey => (
          <Link
            key={storey.id}
            to="/homes/$homeSlug/storeys/$storeySlug"
            params={{ homeSlug: home.slug, storeySlug: storey.slug }}
            search={{ furnished }}
          >
            {storey.name}
          </Link>
        ))}
      />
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
