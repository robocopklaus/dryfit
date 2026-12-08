import { Link, createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { LinkListPage } from '@/components/link-list-page.tsx'
import { loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'

const getHomes = createServerFn({ method: 'GET' }).handler(() => loadHomes())

const Homes = () => (
  <LinkListPage
    heading={m.homesTitle()}
    emptyMessage={m.noHomes()}
    links={Route.useLoaderData().map(home => (
      <Link key={home.id} to="/homes/$homeSlug" params={{ homeSlug: home.slug }}>
        {home.name}
      </Link>
    ))}
  />
)

export const Route = createFileRoute('/')({
  loader: () => getHomes(),
  component: Homes
})
