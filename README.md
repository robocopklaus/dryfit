# DryFit

## Getting started

```sh
cp .env.example .env
docker compose up -d
docker compose exec db createdb -U dryfit dryfit_test
pnpm db:migrate
pnpm dev
```

`pnpm check` runs the tests against the `dryfit_test` database and migrates it first.

## Saving a home

`pnpm save <home|storey|room>` reads one JSON document from stdin, saves it and prints its id. A document with an `id` replaces the saved one; an unknown `id` is an error. Invalid documents are rejected with every error and its path.

```sh
pnpm save home <<< '{ "name": "My home" }'
```
