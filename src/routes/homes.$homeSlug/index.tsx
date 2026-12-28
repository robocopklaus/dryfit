import { createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { boxesInHome, groundOf, hasFurnishing, surfacesInHome } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { FurnishedSwitch } from './-furnished-switch.tsx'
import { Pieces } from './-pieces.tsx'
import { PlacePage } from './-place-page.tsx'
import { SurfacesView } from './-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')

/** `furnished` `true` shows each Room with its first Furnishing; without it, or with any other value, every Room empty. */
const searchSchema = z.object({
  furnished: z.literal('true').optional().catch(undefined)
})

/**
 * The Home's Rooms together in 3D, each Storey raised to its elevation, standing in the ground at its Ground level, and
 * empty, or each Room with the Pieces of its first Furnishing. The camera frames the Rooms' surfaces alone, without the
 * ground or the Pieces, so furnishing the Home leaves the camera where it was. A Home without Storeys, or whose Storeys
 * have no Rooms, says so in place of the view.
 */
const HomePage = () => {
  const home = homeRoute.useLoaderData()
  const { furnished } = Route.useSearch()
  const rooms = home.storeys.flatMap(storey => storey.rooms)
  const surfaces = home.storeys.flatMap(surfacesInHome)
  return (
    <PlacePage
      home={home}
      view={
        home.storeys.length === 0 ? (
          <EmptyMessage figure="stair">{m.noStoreys()}</EmptyMessage>
        ) : rooms.length > 0 ? (
          <SurfacesView surfaces={[...surfaces, ...groundOf(home)]} framed={surfaces}>
            {furnished && (
              <Pieces homeSlug={home.slug} boxes={home.storeys.flatMap(storey => boxesInHome(storey, home.products))} />
            )}
          </SurfacesView>
        ) : (
          <EmptyMessage figure="room">{m.noHomeRooms()}</EmptyMessage>
        )
      }
      switches={hasFurnishing(rooms) && <FurnishedSwitch from={Route.fullPath} />}
    />
  )
}

export const Route = createFileRoute('/homes/$homeSlug/')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { furnished } }) => ({ furnished }),
  /** A Home whose Rooms have no Furnishing shows furnished as empty, so the page drops `furnished` from its URL. */
  loader: async ({ params, deps: { furnished }, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    if (furnished && home && !hasFurnishing(home.storeys.flatMap(storey => storey.rooms)))
      redirect({
        to: '/homes/$homeSlug',
        params,
        search: previous => ({ ...previous, furnished: undefined }),
        throw: true
      })
  },
  component: HomePage
})
