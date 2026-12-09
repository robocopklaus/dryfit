---
name: run-dryfit
description: Run DryFit locally and screenshot the sample Home's pages. Use to see a change in the running app or to take the screenshots a PR shows.
---

# Run DryFit

To drive the app by hand, such as with Claude in Chrome:

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows.
2. Save the sample Home with `pnpm seed`, as `README.md` says. It prints the path and name of each of its pages, as `seedHome` in `scripts/seed-home.ts` lists them.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000<path>` prints `200` for a path `pnpm seed` printed; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.
4. The server renders each page in full, `aria-current` included, and redirects a URL whose search param a route rejects to the URL without it, so `curl` shows both before any script runs.

## Screenshots

`pnpm screenshot <scratchpad>/<dir>` saves the sample Home in place of any saved before, as `pnpm seed` does, and screenshots every page of it in the working tree, one image named after the Home, Storey or Room each page shows, and `pnpm screenshot <scratchpad>/<dir> main` the same at `main`, for the before screenshots a PR shows. A page that renders the same gives the same bytes, so `cmp` on each pair of images is the differential run of a refactor that leaves the pages alone. It first migrates the database `.env` names, the one `pnpm seed` saves to, with the working tree's migrations, so a branch's migration lands there before it is merged; it needs neither the steps above nor a dev server, leaves a running one alone and prints each image's path; on a failure, read `<dir>/vite.log`. At a ref it shows the working tree's sample Home, so a sample Room the ref's model does not know yet shows as the ref reads it. A ref from before #119 serves Rooms only at `/rooms/<id>`, so the script finds none of its pages there: take before screenshots of such a ref with the script as it stood there, run from a worktree of that ref. A ref from before the `slug` columns serves pages only at ids and saves no slug, so the same holds there, against a database of its own, as this script migrates the one `.env` names past them.

Read each image: a Home page passes when it lists its Storeys and shows every Storey's surfaces in place, one above the other, standing in the cork-coloured ground at its Ground level, which hides its cellar and lies under its ground floor's Floors, and cut away above a Storey only that Storey and those below it, framed as the whole Home, the cellar seen through its hole in the ground, a Storey page when it lists its Rooms and shows all their surfaces in place, its Plan when it shows every Room's Footprint in place with the Room's name inside, as the 3D view seen from above, not mirrored, and a Room page when it shows the Room's surfaces, not a blank canvas or an error page. The start page shows whatever else is saved besides the sample Home, so it is no part of the run: screenshot it by hand when a change shows there. Orbiting, zooming and other input need Claude in Chrome. Put each screenshot into the PR as `![<what it shows>](<full path>)` and pass that path to `gh pr create` or `gh pr edit` with `--attach`, which uploads it and swaps the path for its URL.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up.
