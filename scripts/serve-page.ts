import { createServer } from 'node:http'
import { z } from 'zod'

/** Serves the page on a port of its own and gives its URL to the function, until that is done with it. */
export const servePage = async (html: string, visit: (url: string) => Promise<void>): Promise<void> => {
  const server = createServer((_request, response) => response.end(html)).listen(0)
  const { port } = z.object({ port: z.int() }).parse(server.address())
  try {
    await visit(`http://localhost:${port}/`)
  } finally {
    server.close()
  }
}
