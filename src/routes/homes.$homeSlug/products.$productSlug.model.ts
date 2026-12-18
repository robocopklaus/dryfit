import { createFileRoute } from '@tanstack/react-router'
import { loadModel } from '@/lib/db.server.ts'

/** Serves the model of the Product with the slug in the Home with the slug as a GLB, or 404 without one. */
export const Route = createFileRoute('/homes/$homeSlug/products/$productSlug/model')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const model = await loadModel(params.homeSlug, params.productSlug)
        return model
          ? new Response(model, { headers: { 'content-type': 'model/gltf-binary' } })
          : new Response(null, { status: 404 })
      }
    }
  }
})
