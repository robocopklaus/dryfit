# DryFit

## Getting started

```sh
cp .env.example .env
docker compose up -d
pnpm db:migrate
pnpm dev
```

`pnpm seed` saves the sample Home from `scripts/sample-home.ts` in place of any Home saved under its name, and prints the path and name of each of its pages: the Home's, its Storeys', each also with its Plan, and their Rooms'. The start page lists every saved Home.

`pnpm seed <file>` does the same for the Home in a JSON file shaped like the sample Home: `{ name, groundLevel, storeys: [{ name, elevation, rooms }] }`, where `groundLevel` may be left out. An invalid Home is rejected with every error and its path, and nothing is saved. Keep a Home of your own under `local/`, which git ignores; a git worktree does not carry it, so pass its absolute path there.

`pnpm check` runs the tests against a `dryfit_test` database that it recreates on every run.

## Saving a home

The app only shows saved Homes: `pnpm seed` and `pnpm save` are the only ways to write one.

`pnpm save <home|storey|room>` reads one JSON document from stdin, saves it and prints its id. A document with an `id` replaces the saved one; an unknown `id` is an error. A Storey names its Home in `homeId`, and a Room its Storey in `storeyId`. A name its Home or Storey already holds, or for a Home any saved Home, is an error, as `GLOSSARY.md` says under **Name**. Invalid documents are rejected with every error and its path.

```sh
pnpm save home <<< '{ "name": "My home" }'
```
