import { createRouter, stringifySearchWith } from '@tanstack/react-router'
import { routeTree } from '@/routeTree.gen'

export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    // Every search param stays the string the URL holds. The router's default reads one that looks like JSON as JSON,
    // such as the slug of a Storey named `1` as a number, which a schema expecting a slug then misses.
    parseSearch: searchStr => Object.fromEntries(new URLSearchParams(searchStr)),
    stringifySearch: stringifySearchWith(JSON.stringify)
  })
