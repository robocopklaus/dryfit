import { ClientOnly, createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { RoomView } from '@/components/room-view.tsx'
import { surfacesOf } from '@/domain/index.ts'
import { loadRoom } from '@/lib/db.server.ts'

/** Loads the Room with the given id, or null when there is none, as an id that is no UUID names none. */
const getRoom = createServerFn({ method: 'GET' })
  .validator(z.string())
  .handler(async ({ data: id }) => (z.uuid().safeParse(id).success && (await loadRoom(id))) || null)

const RoomPage = () => {
  const room = Route.useLoaderData()
  return (
    <main className="relative h-svh">
      <ClientOnly>
        <RoomView surfaces={surfacesOf(room)} />
      </ClientOnly>
      <h1 className="absolute top-4 left-4 font-heading text-xl font-semibold tracking-tight">{room.name}</h1>
    </main>
  )
}

export const Route = createFileRoute('/rooms/$roomId')({
  loader: async ({ params }) => {
    const room = await getRoom({ data: params.roomId })
    if (!room) throw notFound()
    return room
  },
  component: RoomPage
})
