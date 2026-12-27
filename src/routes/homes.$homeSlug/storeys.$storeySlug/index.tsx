import { createFileRoute, getRouteApi, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { boxesOfFirstFurnishings, hasFurnishing, surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlanView } from './-plan-view.tsx'
import { ViewSwitch } from './-view-switch.tsx'
import { FurnishedSwitch } from '../-furnished-switch.tsx'
import { Pieces } from '../-pieces.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'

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

/**
 * The Storey's Rooms together, each in its place, as they share the Storey's frame: in 3D, or as its Plan, and empty, or
 * each with the Pieces of its first Furnishing.
 */
const StoreyPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const { view, furnished } = Route.useSearch()
  const hasRooms = storey.rooms.length > 0
  const boxes = furnished && boxesOfFirstFurnishings(storey, home.products)
  return (
    <PlacePage
      home={home}
      storey={storey}
      view={
        hasRooms ? (
          view === 'plan' ? (
            <PlanView homeSlug={home.slug} storey={storey} boxes={boxes} />
          ) : (
            <SurfacesView surfaces={storey.rooms.flatMap(surfacesOf)}>
              {boxes && <Pieces homeSlug={home.slug} boxes={boxes} />}
            </SurfacesView>
          )
        ) : (
          <EmptyMessage figure="room">{m.noRooms()}</EmptyMessage>
        )
      }
      switches={
        hasRooms && (
          <>
            <ViewSwitch from={Route.fullPath} />
            {hasFurnishing(storey.rooms) && <FurnishedSwitch from={Route.fullPath} />}
          </>
        )
      }
    />
  )
}

export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { furnished } }) => ({ furnished }),
  /** A Storey whose Rooms have no Furnishing shows furnished as empty, so the page drops `furnished` from its URL. */
  loader: async ({ params, deps: { furnished }, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    if (furnished && storey && !hasFurnishing(storey.rooms))
      redirect({
        to: '/homes/$homeSlug/storeys/$storeySlug',
        params,
        search: previous => ({ ...previous, furnished: undefined }),
        throw: true
      })
  },
  component: StoreyPage
})
