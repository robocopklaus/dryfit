![A folding ruler opens on a green cutting mat and lays out a room. Its door opens onto an armchair, which barrier tape marks until it moves aside. Then the ruler folds into the D of DryFit's logo.](docs/identity/film.svg)

# DryFit

## Getting started

```sh
cp .env.example .env
docker compose up -d --wait
pnpm db:migrate
pnpm dev
```

`pnpm seed` saves the sample Home from `scripts/sample-home.ts` in place of any Home saved under its name, and prints the path and name of each of its pages: the Home's, its Storeys' and their Rooms', each Storey's and Room's also with its Plan, on which a click on one of a Room's Pieces shows its Distances. The start page lists every saved Home.

`pnpm seed <file>` does the same for the Home in a JSON file shaped like the sample Home, from its Products to each Room's Furnishings and the Finishes of its Floor, its Walls, its Ceiling and its Fixtures; `wholeHomeSchema` in `src/domain/home.ts` says which values may be left out. An invalid Home is rejected with every error and its path, and nothing is saved. Keep a Home of your own under `local/`, which git ignores; a git worktree does not carry it, so pass its absolute path there.

The file is the Home's source of truth: put a correction into the file and seed it again. So that nothing saved past the file is lost, `pnpm seed <file>` first compares the file with the Home saved under its name, matching Storeys and Rooms by name. When a saved name, Ground level, Storey elevation or Room differs from the file's, or a saved Storey or Room is missing from it, it saves nothing and lists each with its saved value, in the file's shape, to copy into the file: one that differs at its path in the file, one that is missing by its name, its Storey's for a Room, and the list it belongs in. What only the file holds is new and passes. `pnpm seed <file> --replace` skips the comparison and discards what was saved.

`pnpm check` runs the tests against a `dryfit_test` database that it recreates on every run.

## Saving a home

Homes are written with `pnpm seed` and `pnpm save`; the app shows them.

`pnpm save <home|storey|room>` reads one JSON document from stdin, saves it and prints its id. A document with an `id` replaces the saved one; an unknown `id` is an error. A Storey names its Home in `homeId`, and a Room its Storey in `storeyId`. A name its Home or Storey already holds, or for a Home any saved Home, is an error, as `GLOSSARY.md` says under **Name**. Invalid documents are rejected with every error and its path. A Room is checked on its own, not against the other Rooms of its Storey: only `pnpm seed` rejects Rooms of a Storey that overlap. Saving into a Home seeded from a file makes the next `pnpm seed <file>` refuse until the file holds the change, as above.

```sh
pnpm save home <<< '{ "name": "My home" }'
```

## Running the image

DryFit is published for `linux/amd64` as `ghcr.io/robocopklaus/dryfit`. Its tag `latest` is the last published release, a version such as `0.1.0` is that release, and a full commit hash is that merge to `main`, released or not. The container needs only `DATABASE_URL`, and `SEED_TOKEN` to take a Home ([Seeding into a DryFit that runs elsewhere](#seeding-into-a-dryfit-that-runs-elsewhere)). It applies pending migrations before it takes requests on port 3000 and turns unhealthy when it cannot reach the database. A `compose.yaml` that runs it with Postgres:

```yaml
services:
  app:
    image: ghcr.io/robocopklaus/dryfit
    environment:
      DATABASE_URL: postgres://dryfit:<password>@db/dryfit
      SEED_TOKEN: <token>
    ports:
      - 3000:3000
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
  db:
    image: postgres:19-alpine
    environment:
      POSTGRES_USER: dryfit
      POSTGRES_PASSWORD: <password>
    healthcheck:
      test: pg_isready -h localhost -U dryfit
      interval: 1s
      retries: 30
    volumes:
      - db-data:/var/lib/postgresql
    restart: unless-stopped

volumes:
  db-data:
```

DryFit has no login: keep it on the home network. An older image does not undo a newer one's migrations.

### Seeding into a DryFit that runs elsewhere

`pnpm seed <file> --to <url>` saves the Home into the DryFit at the URL, with its Products' models, and prints the URL and name of each of its pages. Everything else is as without `--to`: an invalid Home or model is reported, the file is compared with the Home saved there, and `--replace` discards what was saved. It needs neither Docker nor `DATABASE_URL`.

Both sides need the same `SEED_TOKEN`, such as `openssl rand -hex 32` prints: the DryFit in its environment, `pnpm seed` in `.env`. A DryFit without one takes no Home.

```sh
pnpm seed local/my-home.json --to https://dryfit.example.com
```

Give an `https` URL, as the token crosses the network readable over `http`. All models go in one request, so a proxy in front of DryFit must let one of their size through.

## Publishing a release

Every merge to `main` updates a draft on the [Releases page](https://github.com/robocopklaus/dryfit/releases) with the next version and its notes, unless nothing merged since the last release is a `feat`, a `fix` or marked `!`. Publish the draft there to give its commit's image the version and `latest`. Edit the notes only right before publishing, as the next merge overwrites them.

When the Release workflow fails because the commit has no image yet, run it again once CI on `main` has published it, but not after a newer release: that would move `latest` back.
