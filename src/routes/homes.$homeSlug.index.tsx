import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { LinkListPage } from '@/components/link-list-page.tsx'
import { m } from '@/paraglide/messages.js'

const homeRoute = getRouteApi('/homes/$homeSlug')

const HomePage = () => {
  const home = homeRoute.useLoaderData()
  return (
    <LinkListPage
      heading={home.name}
      emptyMessage={m.noStoreys()}
      // Highest first, as the Storeys stand in the Home.
      links={home.storeys.toReversed().map(storey => (
        <Link
          key={storey.id}
          to="/homes/$homeSlug/storeys/$storeySlug"
          params={{ homeSlug: home.slug, storeySlug: storey.slug }}
        >
          {storey.name}
        </Link>
      ))}
    />
  )
}

export const Route = createFileRoute('/homes/$homeSlug/')({
  component: HomePage
})
