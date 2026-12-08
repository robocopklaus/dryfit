import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { loadHome } from '@/lib/db.server.ts'

/** Loads the Home with the given id, or null when there is none, as an id that is no UUID names none. */
const getHome = createServerFn({ method: 'GET' })
  .validator(z.string())
  .handler(async ({ data: id }) => (z.uuid().safeParse(id).success && (await loadHome(id))) || null)

/** Loads the whole Home once; the pages below it pick their Storey and Room out of it. */
export const Route = createFileRoute('/homes/$homeId')({
  loader: async ({ params }) => {
    const home = await getHome({ data: params.homeId })
    if (!home) throw notFound()
    return home
  }
})
