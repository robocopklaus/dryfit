# DryFit

## Getting started

```sh
cp .env.example .env
docker compose up -d
pnpm db:migrate
pnpm dev
```

## Saving a home

`pnpm save <home|storey|room>` reads one JSON document from stdin, saves it and prints its id. A document with an `id` replaces the saved one. Invalid documents are rejected with every error and its path.

```sh
pnpm save home <<< '{ "name": "My home" }'
```

## Testing

`pnpm check` runs the tests against a separate `dryfit_test` database, which they migrate themselves. Create it once:

```sh
docker compose exec db createdb -U dryfit dryfit_test
```
