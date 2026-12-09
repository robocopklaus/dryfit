import { createFileRoute, getRouteApi, notFound } from '@tanstack/react-router'
import { surfacesOf } from '@/domain/index.ts'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  return (
    <PlacePage
      heading={room.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} room={room} />}
      view={<SurfacesView surfaces={surfacesOf(room)} />}
    />
  )
}

/** Picks the Room out of its Storey, so a Room of another Storey is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    const room = storey?.rooms.find(({ slug }) => slug === params.roomSlug)
    if (!room) throw notFound()
    return room
  },
  component: RoomPage
})
