import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { LinkListPage } from '@/components/link-list-page.tsx'
import { m } from '@/paraglide/messages.js'

const homeRoute = getRouteApi('/homes/$homeId')

const HomePage = () => {
  const home = homeRoute.useLoaderData()
  return (
    <LinkListPage
      heading={home.name}
      emptyMessage={m.noStoreys()}
      // Highest first, as the Storeys stand in the Home.
      links={home.storeys.toReversed().map(storey => (
        <Link key={storey.id} to="/homes/$homeId/storeys/$storeyId" params={{ homeId: home.id, storeyId: storey.id }}>
          {storey.name}
        </Link>
      ))}
    />
  )
}

export const Route = createFileRoute('/homes/$homeId/')({
  component: HomePage
})
