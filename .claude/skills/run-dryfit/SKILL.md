---
name: run-dryfit
description: Run DryFit locally, screenshot a Home's pages and drive them by hand. Use to see a change in the running app, to take the screenshots a PR shows, to click through a page in a hand check, or to check the built image.
---

# Run DryFit

## Hand checks

A hand check drives a page as a person would, with clicks and key presses, and reads what it shows. A background agent, and several agents at once, run it against `pnpm screenshot <scratchpad>/<dir> [ref] --serve`, which serves a database of its own as a screenshot run does (Screenshots) until stopped. Start it in a Bash call of its own, with `run_in_background` and its output in a file, as a `wait` in the same call waits for the server too, and then wait in one command that ends at the last line it prints, `until grep -qE '^Stop it with|Error' <file>; do sleep 1; done`; that line names the `kill` that stops it. Drive the pages it lists with `openChrome` from `scripts/chrome.ts`, imported by its full path into a script in the scratchpad, as that file's header shows. The browser's `drag` orbits a 3D view, or clicks at a point of it, `hover` points at one and `tap` touches it. After a change that draws something over a view that takes clicks, such as a Distance over a Piece, click on that too: it may keep the click from what lies beneath. Find an open sheet or menu by its role, such as `[role=dialog]`, as a component may replace the `data-slot` of the one it is built on. Claude in Chrome is for a person watching, or for zooming a 3D view, with `pnpm dev`:

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows. Stop a server by its port, `kill $(lsof -tiTCP:<port> -sTCP:LISTEN)`: vite runs under a resolved path that `pkill -f` misses, and a server left running answers in place of the next one.
2. Save the sample Home with `pnpm seed`, as `README.md` says. It prints the path and name of each of its pages, as `pagesOf` in `scripts/home-pages.ts` lists them.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000<path>` prints `200` for a path `pnpm seed` printed; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.
4. The server renders each page in full, `aria-current` included, and redirects a URL whose search param a route rejects to the URL without it, so `curl` shows both before any script runs. The dev database may hold a developer's own Homes, so the markup a PR quotes comes from the HTML `pnpm screenshot` saves (Screenshots), whose database, without `--beside`, holds only the sample Home. What a person sees takes a browser, as the page may change once it hydrates: for `/seed` the server sent DryFit's shell around an empty page, and the browser then showed the not-found page (#394). A page takes input only once it hydrates: until its 3D view has drawn, a click on a control such as the sidebar's trigger does nothing.
5. To drive a git ref by hand, such as for before screenshots orbited to a surface the fixed camera cannot see, serve it with `pnpm screenshot <scratchpad>/<dir> <ref> --serve` and open the URLs it prints.
6. To instrument a dependency, such as with a probe in R3F, edit its prebundled copy in `node_modules/.vite/deps` and restart the server: until then it serves the copy it holds in memory.
7. `curl` and `pnpm screenshot` load each page fresh. To see a 3D view draw again with what it kept from before, as a change to what it draws needs, reach its page by a link from another state of the same page, such as another Furnishing of its Room.
8. To check a server route, such as what `/seed` answers, give `--serve` the token: `SEED_TOKEN=<token> pnpm screenshot <scratchpad>/<dir> [ref] --serve`.
9. To list the requests a page made, such as for a claim that none leaves its origin, read `performance.getEntriesByType('resource')` in the page: it holds up to 250 of the page's own requests, none a worker makes, while Claude in Chrome's network log records only from its first read.

## Against the built image

To check what only the built image has, such as a package the server needs at runtime or what `src/server.ts` does only in production, read [`built-image.md`](built-image.md).

## Screenshots

Plan the runs before taking any:

- A branch that merges into an integration branch, such as a sub-issue's under `/implement-spec`, screenshots only the pages it changes, with `--only`. Every page, wide and narrow, light and dark, is taken once, on the integration branch's tip.
- A refactor that leaves the pages alone screenshots, at both refs, only the pages that run the code it changes, with `--only`, such as `--only=-with-,sample-home,ground-floor,attic` for the Room pages with a Furnishing and the Home and Storey pages with their Rooms' Chosen Furnishings, when it changes how Pieces get their boxes; when unsure which pages run it, it takes every page.
- A change to the app shell, the frame every page shares, such as the header or a sidebar, first probes: it screenshots `--only homes,page-not-found --beside <file>`, with a second Home in the file as below, at the before ref and in the working tree and compares the two. The start and not-found pages stay identical unless the change means to alter them. The full run follows once the probe passes; on a branch that merges into an integration branch the probe is the branch's whole run, and the full run is the integration branch's tip's.
- A `before` directory taken at the same ref with the same options is the before of every later comparison against that ref: reuse it.
- Every page of a ref, wide and narrow, takes 2 to 4 minutes, light and dark side by side. Allow 8 for one whose first line counts other runs than your own.
- Put the runs and the comparison into one background command and wait for its completion notice: one after the other, `pnpm screenshot <after> --narrow … && pnpm screenshot <before> <ref> --narrow … && pnpm screenshot <after> --compare <before>`, or, while nothing else loads the machine, both refs at once, `pnpm screenshot <after> --narrow … & a=$!; pnpm screenshot <before> <ref> --narrow … & b=$!; wait $a; ok=$?; wait $b && [ $ok = 0 ] && pnpm screenshot <after> --compare <before>`.

`pnpm screenshot <scratchpad>/<dir> [ref]` screenshots every page of the sample Home in the working tree or at the ref, one image named after what each page shows, such as `study-with-sideboards.png` for the Study with its Furnishing Sideboards. Where two pages would share a name, such as those of two Rooms named Kitchen on different Storeys, each image is named after its page's path instead, such as `homes-sample-home-storeys-cellar-rooms-kitchen.png`. The comment at the top of `scripts/screenshot.ts` says what a run saves, and `scripts/screenshot-options.ts` what each option does. It needs Postgres running (`docker compose up -d --wait`) and no dev server. Beyond those comments:

- Take the before screenshots a PR shows at `origin/main`, the ref a worktree's branch starts from and a local `main` may lag behind. A ref shows its own sample Home, so a sample Room a branch adds has no before screenshot.
- A run without a ref serves the working tree live, so an edit during it shows in its images or ends it: to go on editing, commit and pass the commit as the ref.
- The script is the branch's in a run at a ref too. So a branch that changes how `scripts/screenshot.ts` takes or names images runs its before screenshots from a checkout of the ref, as otherwise both sides show the change and `--compare` misses it: `git worktree add --detach <scratchpad>/main origin/main`, copy `.env` into it, run `pnpm install --frozen-lockfile --offline` there and, after the runs, `git worktree remove --force <scratchpad>/main`.
- It takes the pages `pnpm seed` prints (step 2), so a page every later run must show, such as one a new search param opens, enters `pagesOf` first; `--path` takes one that a single PR asks for.
- `--only floor-plan,attic-plan` takes the Ground floor's and the Attic's Plans alone. A part that starts with `-` is joined to the option by `=`, such as `--only=-with-`.
- A change to a page without Homes, Storeys or Rooms, or to the figure it shows, needs a run of its own, as the sample Home has all three: `--file` with a Home whose `storeys` are `[]`, and with one whose Storey's `rooms` are `[]`. The start page without a Home, which `--file` cannot show, comes from `--serve`: empty the run's own database, `docker exec dryfit-db-1 psql -U dryfit dryfit_screenshot_<pid> -c 'delete from home'` with the id its `kill` line names, and open the page as Hand checks says.
- A change to a list, to a label or to what a picked Piece shows is also taken with `--file scripts/extreme-home.json --narrow`, a Home of long Names and many Pieces: the header of `scripts/pick-piece.test.ts` lists what it holds.
- The start page leads to the only Home saved, so a run takes it only with `--beside`. A change to its list of Homes shows several: `--only homes --beside <file> --beside <file>` saves the Homes in those JSON files, such as `{ "name": "Canal house", "storeys": [] }`, beside the sample Home, and so does `--serve`. A run takes a page of a Home beside the one shown only when `--path` names it; to take all its pages, pass it with `--file` instead.
- A message key change shows its German with `--locale de`, a change to the page's colours its dark images with `--dark`, which takes them in place of the light ones.
- A page that renders the same gives the same bytes, so `--compare` is the differential run of a refactor that leaves the pages alone, and a PR quotes its counts. The exceptions are a page with a Draco-compressed model, which the sample Home has none of, whose images may differ in their bytes while they look the same, and a `-narrow-details` image, in which one pixel, such as at the underlined number of a Piece among the Products, differed between runs at one ref, for a reason not known. To tell such noise from the branch's change, take the page three times at `origin/main` and three times at the branch, with `--narrow --only <page>`, and compare the six images' checksums: one that both refs share proves noise, while none leaves it open.

### When a run fails

- Read `<dir>/vite.log`; a failure of Chrome prints what Chrome wrote to stderr instead.
- A run whose Chrome ends, such as when it crashes at launch, or whose page takes more than 30 s to hydrate, or then to draw its 3D view, fails: rerun `pnpm screenshot`, once no other screenshot run is running.
- `<url> threw: <message>` is an uncaught error of the page itself, such as a failed hydration, and `<url> logged: <message>` one it wrote to the console, such as a warning of React's: fix it, as a rerun fails too.

### Reading the images

Read [`reading-images.md`](reading-images.md) before you judge an image, show one or something that moves in a PR, or place a Room, a part of one or a Piece in the sample Home so that a screenshot shows it: it says what each page's image must show, which images a PR shows and how to attach them, and which surfaces face the camera. After a `--compare` that finds every image identical, there is none to judge.
