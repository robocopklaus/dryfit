# DryFit

## Getting started

```sh
cp .env.example .env
docker compose up -d
pnpm db:migrate
pnpm dev
```

`pnpm check` runs the tests against a `dryfit_test` database that it recreates on every run.

## Saving a home

`pnpm save <home|storey|room>` reads one JSON document from stdin, saves it and prints its id. A document with an `id` replaces the saved one; an unknown `id` is an error. A Storey names its Home in `homeId`, and a Room its Storey in `storeyId`. Invalid documents are rejected with every error and its path, except that a missing or invalid parent id is reported alone.

```sh
pnpm save home <<< '{ "name": "My home" }'
```
