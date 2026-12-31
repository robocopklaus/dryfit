![A folding ruler opens on a green cutting mat and lays out a room. Its door opens onto an armchair, which barrier tape marks until it moves aside. Then the ruler folds into the D of DryFit's logo.](docs/identity/film.svg)

# DryFit

## Getting started

```sh
pnpm install
pnpm seed
pnpm dev
```

DryFit keeps its database in `data/dryfit.db`, which git ignores, or in the file `DATABASE_FILE` names, such as in `.env` (see `.env.example`). A git worktree so has one of its own, empty at first.

`pnpm seed` saves the sample Home from `scripts/sample-home.ts` in place of any Home saved under its name, and prints the path and name of each of its pages: the Home's, its Storeys' and their Rooms', each Storey's and Room's also with its Plan. On a Room's page, in 3D and on its Plan, a click on one of its Pieces, or on its link in the lists beside them, shows the Piece's Distances, and beside the view its Name, number and sizes. The start page lists every saved Home, or opens the only one.

`pnpm seed <file>` does the same for the Home in a JSON file shaped like the sample Home, from its Products to each Room's Furnishings and the Finishes of its Floor, its Walls, its Ceiling and its Fixtures; `wholeHomeSchema` in `src/domain/home.ts` says which values may be left out. A Room names its Chosen Furnishing by that one's Name, such as `"chosenFurnishing": "Sideboards"`: its Storey's and its Home's page show the Room with it, and a Room that names none empty. An invalid Home is rejected with every error and its path, and nothing is saved. Keep a Home of your own under `local/`, which git ignores; a git worktree does not carry it, so pass its absolute path there.

The file is the Home's source of truth, and the app only shows the Home: put a correction into the file and seed it again. It replaces the Home saved under its name, whatever that holds, so an older copy of the file, or another Home of the same name, does so too.

## Running the image

DryFit is published for `linux/amd64` as `ghcr.io/robocopklaus/dryfit`. Its tag `latest` is the last published release, a version such as `0.1.0` is that release, and a full commit hash is that merge to `main`, released or not. The container listens on port 3000 and needs no variable but `SEED_TOKEN`, to take a Home ([Seeding into a DryFit that runs elsewhere](#seeding-into-a-dryfit-that-runs-elsewhere)). It keeps its database in `/app/data` and applies pending migrations when it first opens it, before it answers a request; an older image does not undo a newer one's. A `compose.yaml` that runs it:

```yaml
services:
  app:
    image: ghcr.io/robocopklaus/dryfit
    environment:
      SEED_TOKEN: <token>
    ports:
      - 3000:3000
    volumes:
      - data:/app/data
    restart: unless-stopped

volumes:
  data:
```

Without the named volume, `docker compose down` loses the saved Homes.

DryFit has no login: keep it on the home network.

### Seeding into a DryFit that runs elsewhere

`pnpm seed <file> --to <url>` saves the Home into the DryFit at the URL, with its Products' models, and prints the URL and name of each of its pages. Everything else is as without `--to`: an invalid Home or model is reported and nothing is saved. It opens no database here.

Both sides need the same `SEED_TOKEN`, such as `openssl rand -hex 32` prints: the DryFit in its environment, `pnpm seed` in `.env`. A DryFit without one takes no Home.

```sh
pnpm seed local/my-home.json --to https://dryfit.example.com
```

Give an `https` URL, as the token crosses the network readable over `http`. All models go in one request, so a proxy in front of DryFit must let one of their size through.

## Publishing a release

Every merge to `main` updates a draft on the [Releases page](https://github.com/robocopklaus/dryfit/releases) with the next version and its notes, unless nothing merged since the last release is a `feat`, a `fix` or marked `!`. Publish the draft there to give its commit's image the version and `latest`. Edit the notes only right before publishing, as the next merge overwrites them.

When the Release workflow fails because the commit has no image yet, run it again once CI on `main` has published it, but not after a newer release: that would move `latest` back.
