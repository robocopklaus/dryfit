---
name: run-dryfit
description: Run DryFit locally and screenshot a Room. Use to see a change in the running app or to take the screenshots a PR shows.
---

# Run DryFit

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows.
2. Save the sample Rooms with `pnpm seed`, as `README.md` says. A Room shows in 3D at `/rooms/<id>`.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/rooms/<id>` prints `200`; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.

## Screenshots

Headless Chrome draws WebGL only through SwiftShader, and the virtual time budget lets the scene render before the capture. Its own profile lets it run beside an open Chrome:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --user-data-dir=<scratchpad>/chrome-profile --use-angle=swiftshader --enable-unsafe-swiftshader \
  --hide-scrollbars --window-size=1280,800 --virtual-time-budget=20000 \
  --screenshot=<scratchpad>/<room>.png http://localhost:3000/rooms/<id>
```

Read each image: it passes when it shows the Room's surfaces, not a blank canvas or an error page. Orbiting, zooming and other input need Claude in Chrome. `gh` uploads no images: name each screenshot's full path for the user to drop into the PR.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up.

## Before screenshots

Screenshot `main` the same way, from a worktree:

1. Stop the branch's dev server as the `pnpm check` section below does: only one serves port 3000.
2. `git worktree add --detach <scratchpad>/before main`, then `ln -s` the repo's `node_modules` into it and copy its `.env`.
3. Run `pnpm dev` there and wait for it as step 3 above says. It shares the database, so the ids `pnpm seed` printed open the same Rooms.
4. Once its screenshots pass, stop it, `git worktree remove --force <scratchpad>/before` and restart the branch's dev server.

## `pnpm check` beside the dev server

`pnpm check` runs `vite build`, which regenerates `src/paraglide`; a dev server running meanwhile then answers every page with a 500, `Cannot find module 'virtual:paraglide/…'`. Stop the dev server before `pnpm check` with `lsof -ti tcp:3000 -sTCP:LISTEN | xargs kill`, and start it again afterwards.
