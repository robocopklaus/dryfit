import { createFileRoute, notFound, retainSearchParams } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { loadHome } from '@/lib/db.server.ts'

/** Loads the Home with the given slug, or null when there is none. */
const getHome = createServerFn({ method: 'GET' })
  .validator(z.string())
  .handler(async ({ data: slug }) => (await loadHome(slug)) ?? null)

/** PROTOTYPE: here, so links between the Home's pages keep the variant. */
const searchSchema = z.object({ variant: z.enum(['today', 'list', 'stepper', 'panel']).optional().catch(undefined) })

/** Loads the whole Home once; the pages below it pick their Storey and Room out of it. */
export const Route = createFileRoute('/homes/$homeSlug')({
  validateSearch: searchSchema,
  search: { middlewares: [retainSearchParams(['variant'])] },
  loader: async ({ params }) => {
    const home = await getHome({ data: params.homeSlug })
    if (!home) throw notFound()
    return home
  }
})
