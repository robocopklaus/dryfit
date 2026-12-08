import { createFileRoute, getRouteApi, notFound } from '@tanstack/react-router'
import { PlaceBreadcrumb } from '@/components/place-breadcrumb.tsx'
import { PlacePage } from '@/components/place-page.tsx'
import { SurfacesView } from '@/components/surfaces-view.tsx'
import { surfacesOf } from '@/domain/index.ts'

const homeRoute = getRouteApi('/homes/$homeId')
const storeyRoute = getRouteApi('/homes/$homeId/storeys/$storeyId')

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
export const Route = createFileRoute('/homes/$homeId/storeys/$storeyId/rooms/$roomId')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    const room = storey?.rooms.find(({ id }) => id === params.roomId)
    if (!room) throw notFound()
    return room
  },
  component: RoomPage
})
