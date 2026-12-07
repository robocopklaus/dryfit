---
name: run-dryfit
description: Run DryFit locally and screenshot a Room. Use to see a change in the running app or to take the screenshots a PR shows.
---

# Run DryFit

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows.
2. Save the sample Rooms with `pnpm seed`, as `README.md` says. A Room shows in 3D at `/rooms/<id>`.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/rooms/<id>` prints `200`; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.

## Screenshots

`pnpm screenshot <scratchpad>/<dir>` screenshots every sample Room in the working tree, and `pnpm screenshot <scratchpad>/<dir> main` the same at `main`, for the before screenshots a PR shows. It needs no dev server and leaves a running one alone; it prints each image's path.

Read each image: it passes when it shows the Room's surfaces, not a blank canvas or an error page. Orbiting, zooming and other input need Claude in Chrome. `gh` uploads no images: name each screenshot's full path for the user to drop into the PR.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up.

## `pnpm check` beside the dev server

`pnpm check` runs `vite build`, which regenerates `src/paraglide`; a dev server running meanwhile then answers every page with a 500, `Cannot find module 'virtual:paraglide/…'`. Stop the dev server before `pnpm check` with `lsof -ti tcp:3000 -sTCP:LISTEN | xargs kill`, and start it again afterwards.
