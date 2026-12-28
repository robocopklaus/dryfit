import { createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { boxesOf, distancesOf, productsOf, surfacesOf } from '@/domain/index.ts'
import { FurnishingLine, furnishingRowsOf } from './-furnishing-list.tsx'
import { PlanView } from './-plan-view.tsx'
import { RoomDetails } from './-room-details.tsx'
import { ViewSwitch } from './-view-switch.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'
import { Pieces } from '../-pieces.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/**
 * `view` `plan` shows the Room's Plan; without it, or with any other value, the page shows the Room in 3D.
 * `furnishing` is the slug of the Furnishing shown; without it the page shows the Room empty.
 * `piece` is the number of the Piece picked on the Plan, counted from 1 among the Furnishing's; without it none is.
 */
const searchSchema = z.object({
  view: z.literal('plan').optional().catch(undefined),
  furnishing: z.string().optional(),
  piece: z.string().optional()
})

/**
 * The Room in 3D or as its Plan, and empty or holding the Pieces of the Furnishing `furnishing` names, and beside it its
 * details, with the list of its Furnishings.
 */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { view, furnishing: slug, piece } = Route.useSearch()
  const furnishing = room.furnishings.find(other => other.slug === slug)
  const boxes = furnishing ? boxesOf(room, furnishing, home.products) : []
  const rows = furnishingRowsOf(room, home.products)
  const products = furnishing ? productsOf(furnishing, home.products) : []
  // None for a Piece without a box, which its Home's schema rejects, though the URL may name it.
  const picked = boxes.find(box => String(box.piece + 1) === piece)
  return (
    <PlacePage
      home={home}
      storey={storey}
      room={room}
      view={
        view === 'plan' ? (
          <PlanView
            homeSlug={home.slug}
            storey={storey}
            roomAlone={room}
            boxes={boxes}
            picked={picked}
            distances={furnishing && picked ? distancesOf(room, furnishing, home.products, picked.piece) : undefined}
          />
        ) : (
          <SurfacesView surfaces={surfacesOf(room)}>
            <Pieces homeSlug={home.slug} boxes={boxes} />
          </SurfacesView>
        )
      }
      switches={<ViewSwitch from={Route.fullPath} />}
      line={<FurnishingLine rows={rows} shownSlug={furnishing?.slug} />}
      details={<RoomDetails room={room} rows={rows} boxes={boxes} products={products} />}
    />
  )
}

/** Picks the Room out of its Storey, so a Room of another Storey is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { view, furnishing, piece } }) => ({ view, furnishing, piece }),
  /**
   * Each Room mounts its page anew, so its 3D view starts framed however the last one was orbited, and on a narrow screen
   * its details start closed; another of its Furnishings leaves the view as it was.
   */
  remountDeps: ({ params }) => params,
  /**
   * A `furnishing` naming no Furnishing of the Room is dropped from the URL, as the page shows the Room empty then, and
   * its link to the Room empty is marked as the current page; so is a `piece` naming none of the Furnishing's Pieces, or
   * one where the page shows no Plan or no Furnishing.
   */
  loader: async ({ params, deps: { view, furnishing, piece }, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    const room = storey?.rooms.find(({ slug }) => slug === params.roomSlug)
    if (!room) throw notFound()
    const shown = room.furnishings.find(({ slug }) => slug === furnishing)
    const pickable = view === 'plan' && shown ? shown.pieces.map((_, i) => String(i + 1)) : []
    const picked = pickable.find(number => number === piece)
    if (furnishing !== shown?.slug || piece !== picked)
      redirect({
        to: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug',
        params,
        search: previous => ({ ...previous, furnishing: shown?.slug, piece: picked }),
        throw: true
      })
    return room
  },
  component: RoomPage
})
