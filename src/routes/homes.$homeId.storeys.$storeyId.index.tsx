import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { LinkListPage } from '@/components/link-list-page.tsx'
import { PlaceBreadcrumb } from '@/components/place-breadcrumb.tsx'
import { m } from '@/paraglide/messages.js'

const homeRoute = getRouteApi('/homes/$homeId')
const storeyRoute = getRouteApi('/homes/$homeId/storeys/$storeyId')

const StoreyPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  return (
    <LinkListPage
      heading={storey.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} />}
      emptyMessage={m.noRooms()}
      links={storey.rooms.map(room => (
        <Link
          key={room.id}
          to="/homes/$homeId/storeys/$storeyId/rooms/$roomId"
          params={{ homeId: home.id, storeyId: storey.id, roomId: room.id }}
        >
          {room.name}
        </Link>
      ))}
    />
  )
}

export const Route = createFileRoute('/homes/$homeId/storeys/$storeyId/')({
  component: StoreyPage
})
