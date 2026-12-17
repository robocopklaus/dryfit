---
name: run-dryfit
description: Run DryFit locally and screenshot a Home's pages. Use to see a change in the running app or to take the screenshots a PR shows.
---

# Run DryFit

To drive the app by hand, such as with Claude in Chrome:

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows. Stop a server by its port, `kill $(lsof -tiTCP:<port> -sTCP:LISTEN)`: vite runs under a resolved path that `pkill -f` misses, and a server left running answers in place of the next one.
2. Save the sample Home with `pnpm seed`, as `README.md` says. It prints the path and name of each of its pages, as `seedHome` in `scripts/seed.ts` lists them.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000<path>` prints `200` for a path `pnpm seed` printed; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.
4. The server renders each page in full, `aria-current` included, and redirects a URL whose search param a route rejects to the URL without it, so `curl` shows both before any script runs.
5. To drive a git ref by hand, such as for before screenshots orbited to a surface the fixed camera cannot see, serve it from a worktree of its own: `git worktree add --detach <dir> <ref>`, then in `<dir>` run `pnpm install --frozen-lockfile --offline`, copy `.env` into it and start `node_modules/.bin/vite dev --port <port> --strictPort --bypass-lock`. Without `.env` every page answers 500. Remove the worktree with `git worktree remove --force <dir>` once done.
6. To instrument a dependency, such as with a probe in R3F, edit its prebundled copy in `node_modules/.vite/deps` and restart the server: until then it serves the copy it holds in memory.

## Screenshots

`pnpm screenshot <scratchpad>/<dir>` screenshots every page of the sample Home in the working tree, one image named after the Home, Storey or Room each page shows, such as `study-with-sideboards.png` for the Study with its Furnishing Sideboards, and `pnpm screenshot <scratchpad>/<dir> origin/main` the same at `origin/main`, the ref a worktree's branch starts from and a local `main` may lag behind, for the before screenshots a PR shows. Options narrow the run: `--only <part>,<part>` takes only the pages whose image name contains a part, such as `--only floor,attic`, or `--only floor-plan,attic-plan` for the Ground floor's and the Attic's Plans alone; `--file <path>` the Home in a JSON file in place of the sample Home, such as one kept under `local/`; `--narrow` each page a second time on a narrow screen, as `<name>-narrow.png`. That screen is 500 px wide, as narrow as headless Chrome lays a page out: a narrower `--window-size` only crops the image of a page laid out 500 px wide, so it shows a page cut off, never a narrower layout. A page that renders the same gives the same bytes, so `cmp` on each pair of images is the differential run of a refactor that leaves the pages alone. Each run creates a database of its own beside the one `.env` names, migrates it and saves the sample Home to it with that code's own migrations and `pnpm seed`, serves it on a free port and drops the database once done, or at the next run if it was killed, so a ref from before a migration runs as it did, and the dev database and other runs at the same time are left alone. It needs Postgres running (`docker compose up -d --wait`), but neither the other steps above nor a dev server, leaves a running one alone and prints each image's path. At a ref it shows that ref's own sample Home, so a sample Room a branch adds has no before screenshot.

### When a run fails

- Read `<dir>/vite.log`; a failure of Chrome prints what Chrome wrote to stderr instead.
- A page whose Chrome ends on a signal, or whose 3D view has not drawn when Chrome takes the image, is tried once more, after a warning. When a 3D view has not drawn again, rerun `pnpm screenshot` once no other screenshot run is running: a busy machine can draw no frame within the virtual time budget.
- A Chrome that ends on status 2 with its image saved is #227: rerun `pnpm screenshot`.
- A ref from before #121 is refused, as its `pnpm seed` does not print every page: take before screenshots of such a ref with the script as it stood there, run from a worktree of that ref.

### Reading the images

Read each image: a Home page passes when it lists its Storeys and shows every Storey's surfaces in place, one above the other, standing in the cork-coloured ground at its Ground level, which hides its cellar and lies under its ground floor's Floors, and cut away above a Storey only that Storey and those below it, framed as the whole Home, the cellar seen through its hole in the ground, a Storey page when it lists its Rooms and shows all their surfaces in place, its Plan when it shows every Room's Footprint in place with the Room's name inside, as the 3D view seen from above, not mirrored, and a Room page when it shows the Room's surfaces, not a blank canvas or an error page, and with a Furnishing each of its Pieces as a box in place. Compare a Plan's before and after images label by label: a length or area the before image shows and the after image lacks is a finding to put to the user, unless the change means to hide it. The start page shows whatever else is saved besides the sample Home, so it is no part of the run: screenshot it by hand when a change shows there. Orbiting, zooming and other input need Claude in Chrome. Put each screenshot into the PR as `![<what it shows>](<full path>)` and pass that path to `gh pr create` or `gh pr edit` with `--attach`, which uploads it and swaps the path for its URL.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up where the model allows it: a Wall between two Rooms is no outside Wall, and an Opening in it appears in both Rooms. A surface whose inside must face away, such as a gable Window at the Room's +x end, is shown by orbiting to it by hand, as step 5 says for a ref.
