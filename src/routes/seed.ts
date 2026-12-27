import { createFileRoute } from '@tanstack/react-router'
import { readSeedToken } from '@/lib/seed-token.server.ts'
import { answerSeed } from '@/lib/seed.server.ts'

/** Takes a Home from `pnpm seed <file> --to <url>`. */
export const Route = createFileRoute('/seed')({
  server: {
    handlers: {
      POST: ({ request }) => answerSeed(request, readSeedToken()),
      ANY: () => new Response(null, { status: 405, headers: { allow: 'POST' } })
    }
  }
})
