import { Link, createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { boxesInHome, groundOf, hasFurnishing, surfacesInHome, type Storey } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { FurnishedSwitch } from './-furnished-switch.tsx'
import { Pieces } from './-pieces.tsx'
import { PlacePage } from './-place-page.tsx'
import { SurfacesView } from './-surfaces-view.tsx'
import { SwitchTrack } from './-switch-track.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')

/**
 * `upTo` names the slug of the Storey above which the Home is cut away; without it the page shows every Storey.
 * `furnished` `true` shows each Room with its first Furnishing; without it, or with any other value, every Room empty.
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
 * the current page, each keeping `furnished`. Cut away above the highest Storey, the Home shows whole, so its link drops
 * `upTo`.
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

/**
 * The Home's Rooms together in 3D, each Storey raised to its elevation, cut away above the Storey `upTo` names, standing
 * in the ground at its Ground level, which every cut shows, and empty, or each Room with the Pieces of its first
 * Furnishing, which a Storey cut away takes with it. The camera frames the whole Home's surfaces alone, without the
 * ground or the Pieces, so cutting it away or furnishing it leaves the camera where it was. A Home without Storeys, or
 * whose Storeys have no Rooms, says so in place of the view; with two Storeys or more it can be cut away all the same.
 */
const HomePage = () => {
  const home = homeRoute.useLoaderData()
  const { upTo, furnished } = Route.useSearch()
  const rooms = home.storeys.flatMap(storey => storey.rooms)
  // Loaded lowest first, so a Storey's index counts the Storeys below it.
  const upToIndex = home.storeys.findIndex(({ slug }) => slug === upTo)
  const shown = upToIndex === -1 ? home.storeys : home.storeys.slice(0, upToIndex + 1)
  return (
    <PlacePage
      home={home}
      view={
        home.storeys.length === 0 ? (
          <EmptyMessage figure="stair">{m.noStoreys()}</EmptyMessage>
        ) : rooms.length > 0 ? (
          <SurfacesView
            surfaces={[...shown.flatMap(surfacesInHome), ...groundOf(home)]}
            framed={home.storeys.flatMap(surfacesInHome)}
          >
            {furnished && (
              <Pieces homeSlug={home.slug} boxes={shown.flatMap(storey => boxesInHome(storey, home.products))} />
            )}
          </SurfacesView>
        ) : (
          <EmptyMessage figure="room">{m.noHomeRooms()}</EmptyMessage>
        )
      }
      switches={hasFurnishing(rooms) && <FurnishedSwitch from={Route.fullPath} />}
    >
      {home.storeys.length > 1 && <CutAway storeys={home.storeys.toReversed()} />}
    </PlacePage>
  )
}

export const Route = createFileRoute('/homes/$homeSlug/')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { upTo, furnished } }) => ({ upTo, furnished }),
  /**
   * Only a Storey below the highest cuts the Home away, so the page drops any other `upTo` from its URL, as it shows
   * every Storey then, and its link to the whole Home is marked as the current page. A Home whose Rooms have no
   * Furnishing shows furnished as empty, so the page drops `furnished` from its URL too. A Home cut away above Storeys
   * whose Rooms have none keeps it, so the choice stays while cutting the Home away, as its switch does.
   */
  loader: async ({ params, deps: { upTo, furnished }, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    const isUpToKept = upTo === undefined || Boolean(home?.storeys.slice(0, -1).some(({ slug }) => slug === upTo))
    const isFurnishedKept = !furnished || hasFurnishing(home?.storeys.flatMap(storey => storey.rooms) ?? [])
    if (!isUpToKept || !isFurnishedKept)
      redirect({
        to: '/homes/$homeSlug',
        params,
        search: { upTo: isUpToKept ? upTo : undefined, furnished: isFurnishedKept ? furnished : undefined },
        throw: true
      })
  },
  component: HomePage
})
