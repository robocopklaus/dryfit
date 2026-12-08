import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { LinkList } from '@/components/link-list.tsx'
import { PlaceBreadcrumb } from '@/components/place-breadcrumb.tsx'
import { SurfacesPage } from '@/components/surfaces-page.tsx'
import { surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'

const homeRoute = getRouteApi('/homes/$homeId')
const storeyRoute = getRouteApi('/homes/$homeId/storeys/$storeyId')

/** The Storey's Rooms together in 3D, each in its place, as they share the Storey's frame, with a link to each. */
const StoreyPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  return (
    <SurfacesPage
      heading={storey.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} />}
      surfaces={storey.rooms.flatMap(surfacesOf)}
    >
      <LinkList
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
    </SurfacesPage>
  )
}

export const Route = createFileRoute('/homes/$homeId/storeys/$storeyId/')({
  component: StoreyPage
})
