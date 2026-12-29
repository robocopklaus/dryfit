import { createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { boxesInHome, groundOf, hasChosenFurnishing, surfacesInHome } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { FurnishedSwitch } from './-furnished-switch.tsx'
import { Pieces } from './-pieces.tsx'
import { PlacePage } from './-place-page.tsx'
import { RoomList } from './-room-list.tsx'
import { SurfacesView } from './-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')

/** `empty` `true` shows every Room empty; without it, or with any other value, each Room with its Chosen Furnishing. */
const searchSchema = z.object({
  empty: z.literal('true').optional().catch(undefined)
})

/**
 * The Home's Rooms together in 3D, each Storey raised to its elevation, standing in the ground at its Ground level,
 * each Room with the Pieces of its Chosen Furnishing or, with `empty`, every Room empty. The camera frames the Rooms'
 * surfaces alone, without the ground or the Pieces, so showing the Home empty leaves the camera where it was. A
 * Home without Storeys, or whose Storeys have no Rooms, says so in place of the view.
 */
const HomePage = () => {
  const home = homeRoute.useLoaderData()
  const { empty } = Route.useSearch()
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
            {!empty && (
              <Pieces homeSlug={home.slug} boxes={home.storeys.flatMap(storey => boxesInHome(storey, home.products))} />
            )}
          </SurfacesView>
        ) : (
          <EmptyMessage figure="room">{m.noHomeRooms()}</EmptyMessage>
        )
      }
      switches={hasChosenFurnishing(rooms) && <FurnishedSwitch from={Route.fullPath} />}
      details={rooms.length > 0 && <RoomList home={home} />}
    />
  )
}

export const Route = createFileRoute('/homes/$homeSlug/')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { empty } }) => ({ empty }),
  /** A Home whose Rooms have no Chosen Furnishing is empty either way, so the page drops `empty` from its URL. */
  loader: async ({ params, deps: { empty }, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    if (empty && home && !hasChosenFurnishing(home.storeys.flatMap(storey => storey.rooms)))
      redirect({
        to: '/homes/$homeSlug',
        params,
        search: previous => ({ ...previous, empty: undefined }),
        throw: true
      })
  },
  component: HomePage
})
