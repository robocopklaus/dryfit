---
name: run-dryfit
description: Run DryFit locally to see a change in the app: start it, save the sample Rooms, open or screenshot a Room. Use for the screenshots a PR shows.
---

# Run DryFit

1. Set up as `README.md`'s Getting started says, with `pnpm dev` in the background; it serves http://localhost:3000.
2. `pnpm seed` saves the sample Rooms in a new Home and prints each Room's id and name. A Room shows in 3D at `/rooms/<id>`.

## Screenshots

Headless Chrome draws WebGL only through SwiftShader, and the virtual time budget lets the scene render before the capture. Its own profile lets it run beside an open Chrome:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --user-data-dir=<scratchpad>/chrome-profile --use-angle=swiftshader --enable-unsafe-swiftshader \
  --hide-scrollbars --window-size=1280,800 --virtual-time-budget=8000 \
  --screenshot=<scratchpad>/<room>.png http://localhost:3000/rooms/<id>
```

Read each image to check it. Orbiting, zooming and other input need Claude in Chrome. `gh` uploads no images: name each screenshot's full path for the user to drop into the PR.

## `pnpm check` beside the dev server

`pnpm check` runs `vite build`, which regenerates `src/paraglide`; a dev server running meanwhile then answers every page with a 500, `Cannot find module 'virtual:paraglide/…'`. Stop the dev server before `pnpm check` and start it again afterwards.
