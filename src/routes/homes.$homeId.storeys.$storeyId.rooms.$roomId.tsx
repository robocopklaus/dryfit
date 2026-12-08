import { ClientOnly, createFileRoute, getRouteApi, notFound } from '@tanstack/react-router'
import { PlaceBreadcrumb } from '@/components/place-breadcrumb.tsx'
import { RoomView } from '@/components/room-view.tsx'
import { surfacesOf } from '@/domain/index.ts'

const homeRoute = getRouteApi('/homes/$homeId')
const storeyRoute = getRouteApi('/homes/$homeId/storeys/$storeyId')

const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  return (
    <main className="relative h-svh">
      <ClientOnly>
        <RoomView surfaces={surfacesOf(room)} />
      </ClientOnly>
      <header className="absolute top-4 left-4 flex flex-col gap-1">
        <PlaceBreadcrumb home={home} storey={storey} room={room} />
        <h1 className="font-heading text-xl font-semibold tracking-tight">{room.name}</h1>
      </header>
    </main>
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
