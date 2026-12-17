import { createRouter } from '@tanstack/react-router'
import { routeTree } from '@/routeTree.gen'

export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    // Every search param stays the string the URL holds. The router's default reads one that looks like a number or a
    // boolean as one, such as the slug of a Storey named `1`, which a schema expecting a slug then misses.
    parseSearch: search => Object.fromEntries(new URLSearchParams(search)),
    stringifySearch: (search: Record<string, string | undefined>) => {
      const params = new URLSearchParams(
        Object.entries(search).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]]))
      )
      return params.size ? `?${params}` : ''
    }
  })
