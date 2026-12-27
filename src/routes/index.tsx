import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { PageHeader } from '@/components/page-header.tsx'
import type { Home } from '@/domain/index.ts'
import { loadHome, loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'
import { type HomeParts, PrototypeStartPage } from './-prototype-start-page.tsx'

// PROTOTYPE: loads each Home whole and sends its Footprints alone; the real page would query just those.
const getHomes = createServerFn({ method: 'GET' }).handler(async () =>
  (await Promise.all((await loadHomes()).map(({ slug }) => loadHome(slug)))).filter(home => home !== undefined)
)

const partsOf = (homes: Home[]): HomeParts[] => {
  return homes.flatMap(home =>
    home
      ? [
          {
            id: home.id,
            slug: home.slug,
            name: home.name,
            storeys: home.storeys
              .toReversed()
              .filter(({ rooms }) => rooms.length > 0)
              .map(({ id, name, rooms }) => ({ id, name, footprints: rooms.map(({ footprint }) => footprint) }))
          }
        ]
      : []
  )
}

const Homes = () => {
  const homes = Route.useLoaderData()
  const { variant = 'a', bare } = Route.useSearch()
  return (
    <>
      <PageHeader above={[]} current={m.homesTitle()} />
      {homes.length === 0 ? (
        <EmptyMessage figure="house">{m.noHomes()}</EmptyMessage>
      ) : (
        <PrototypeStartPage homes={partsOf(homes)} wholeHomes={homes} variant={variant} isBare={bare === 'true'} />
      )}
    </>
  )
}

export const Route = createFileRoute('/')({
  validateSearch: z.object({
    variant: z.enum(['a', 'b', 'c', 'd']).optional().catch(undefined),
    bare: z.literal('true').optional().catch(undefined)
  }),
  loader: () => getHomes(),
  component: Homes
})
