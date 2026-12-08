import { createFileRoute, notFound } from '@tanstack/react-router'

/** Picks the Storey out of its Home, so a Storey of another Home is not found. */
export const Route = createFileRoute('/homes/$homeId/storeys/$storeyId')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData: home } = await parentMatchPromise
    const storey = home?.storeys.find(({ id }) => id === params.storeyId)
    if (!storey) throw notFound()
    return storey
  }
})
