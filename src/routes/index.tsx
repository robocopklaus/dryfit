import { Link, createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { LinkList } from '@/components/link-list.tsx'
import { loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'

const getHomes = createServerFn({ method: 'GET' }).handler(() => loadHomes())

const Homes = () => {
  const homes = Route.useLoaderData()
  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{m.homesTitle()}</h1>
      </header>
      {homes.length === 0 && <EmptyMessage>{m.noHomes()}</EmptyMessage>}
      <LinkList
        links={homes.map(home => (
          <Link key={home.id} to="/homes/$homeSlug" params={{ homeSlug: home.slug }}>
            {home.name}
          </Link>
        ))}
      />
    </main>
  )
}

export const Route = createFileRoute('/')({
  loader: () => getHomes(),
  component: Homes
})
