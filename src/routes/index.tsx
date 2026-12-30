import { Link, createFileRoute, getRouteApi, redirect, rootRouteId } from '@tanstack/react-router'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { PageHeader } from '@/components/page-header.tsx'
import { m } from '@/paraglide/messages.js'

const rootRoute = getRouteApi(rootRouteId)

/** Every saved Home, as the root route loads them for the sidebar too, each linking to its page. */
const Homes = () => {
  const { homes } = rootRoute.useLoaderData()
  return (
    <>
      <PageHeader above={[]} current={m.homesTitle()} />
      <div className="flex flex-1 flex-col gap-6 p-4">
        {homes.length === 0 && <EmptyMessage figure="house">{m.noHomes()}</EmptyMessage>}
        {homes.length > 0 && (
          <ul className="flex flex-col gap-2 text-lg [&_a]:underline [&_a]:underline-offset-4">
            {homes.map(home => (
              <li key={home.slug}>
                <Link to="/homes/$homeSlug" params={{ homeSlug: home.slug }}>
                  {home.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

export const Route = createFileRoute('/')({
  /** The only Home saved opens in place of a list of one; temporarily, as a second may be saved any time. */
  loader: async ({ parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    const [home, ...others] = loaderData?.homes ?? []
    if (home && others.length === 0) redirect({ to: '/homes/$homeSlug', params: { homeSlug: home.slug }, throw: true })
  },
  component: Homes
})
