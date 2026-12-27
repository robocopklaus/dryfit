import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { ModelsOnMat } from '@/components/models-on-mat.tsx'
import { PageHeader } from '@/components/page-header.tsx'
import { loadHome, loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'

/** Every saved Home whole, ordered by Name, leaving out one deleted in between. */
const getHomes = createServerFn({ method: 'GET' }).handler(async () =>
  (await Promise.all((await loadHomes()).map(({ slug }) => loadHome(slug)))).filter(home => home !== undefined)
)

const Homes = () => {
  const homes = Route.useLoaderData()
  return (
    <>
      <PageHeader above={[]} current={m.homesTitle()} />
      {homes.length > 0 ? (
        <ModelsOnMat homes={homes} />
      ) : (
        <div className="flex flex-1 flex-col p-4">
          <EmptyMessage figure="house">{m.noHomes()}</EmptyMessage>
        </div>
      )}
    </>
  )
}

export const Route = createFileRoute('/')({
  loader: () => getHomes(),
  component: Homes
})
