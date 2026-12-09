---
name: run-dryfit
description: Run DryFit locally and screenshot the sample Home's pages. Use to see a change in the running app or to take the screenshots a PR shows.
---

# Run DryFit

To drive the app by hand, such as with Claude in Chrome:

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows.
2. Save the sample Home with `pnpm seed`, as `README.md` says. It prints the path of each of its pages: the Home's, where all its Storeys show together in 3D, the same with `?upTo=<storeySlug>` for each Storey but the highest, where the Storeys above that one are cut away, each Storey's, where all its Rooms show together in 3D, the same with `?view=plan`, where they show as the Storey's Plan, and each Room's, where the Room shows in 3D.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000<path>` prints `200` for a path `pnpm seed` printed; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.
4. The server renders each page in full, `aria-current` included, and redirects a URL whose search param a route rejects to the URL without it, so `curl` shows both before any script runs.

## Screenshots

`pnpm screenshot <scratchpad>/<dir>` saves the sample Home in place of any saved before, as `pnpm seed` does, and screenshots every page of it in the working tree, one image named after the Home, Storey or Room each page shows, and `pnpm screenshot <scratchpad>/<dir> main` the same at `main`, for the before screenshots a PR shows. A page that renders the same gives the same bytes, so `cmp` on each pair of images is the differential run of a refactor that leaves the pages alone. It needs neither the steps above nor a dev server, leaves a running one alone and prints each image's path; on a failure, read `<dir>/vite.log`. At a ref it shows the working tree's sample Home, so a sample Room the ref's model does not know yet shows as the ref reads it. A ref from before #119 serves Rooms only at `/rooms/<id>`, so the script finds none of its pages there: take before screenshots of such a ref with the script as it stood there, run from a worktree of that ref. A ref from before the `slug` columns serves pages only at ids and saves no slug, so the same holds there, and only while the database has not yet been migrated past it.

Read each image: a Home page passes when it lists its Storeys and shows every Storey's surfaces in place, one above the other, and cut away above a Storey only that Storey and those below it, framed as the whole Home, a Storey page when it lists its Rooms and shows all their surfaces in place, its Plan when it shows every Room's Footprint in place with the Room's name inside, as the 3D view seen from above, not mirrored, and a Room page when it shows the Room's surfaces, not a blank canvas or an error page. The start page shows whatever else is saved besides the sample Home, so it is no part of the run: screenshot it by hand when a change shows there. Orbiting, zooming and other input need Claude in Chrome. `gh` uploads no images: name each screenshot's full path for the user to drop into the PR.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up.

## `pnpm check` beside the dev server

`pnpm check` runs `vite build`, which regenerates `src/paraglide`; a dev server running meanwhile then answers every page with a 500, `Cannot find module 'virtual:paraglide/…'`. Stop the dev server before `pnpm check` with `lsof -ti tcp:3000 -sTCP:LISTEN | xargs kill`, and start it again afterwards.
