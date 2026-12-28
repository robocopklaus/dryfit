import { createFileRoute, notFound } from '@tanstack/react-router'
import { z } from 'zod'

/**
 * `view` `plan` shows the Plan of the page's Storey or Room; without it, or with any other value, the page shows it in
 * 3D.
 */
const searchSchema = z.object({
  view: z.literal('plan').optional().catch(undefined)
})

/** Picks the Storey out of its Home, so a Storey of another Home is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug')({
  validateSearch: searchSchema,
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    const storey = home?.storeys.find(({ slug }) => slug === params.storeySlug)
    if (!storey) throw notFound()
    return storey
  }
})
