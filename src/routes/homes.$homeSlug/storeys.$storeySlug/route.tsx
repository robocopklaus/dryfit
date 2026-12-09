import { createFileRoute, notFound } from '@tanstack/react-router'

/** Picks the Storey out of its Home, so a Storey of another Home is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    const storey = home?.storeys.find(({ slug }) => slug === params.storeySlug)
    if (!storey) throw notFound()
    return storey
  }
})
