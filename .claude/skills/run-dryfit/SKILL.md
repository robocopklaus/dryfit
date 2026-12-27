---
name: run-dryfit
description: Run DryFit locally, screenshot a Home's pages and drive them by hand. Use to see a change in the running app, to take the screenshots a PR shows, to click through a page in a hand check, or to check the built image.
---

# Run DryFit

## Hand checks

A hand check drives a page as a person would, with clicks and key presses, and reads what it shows. A background agent, and several agents at once, run it against `pnpm screenshot <scratchpad>/<dir> [ref] --serve`, which serves a database of its own as a screenshot run does (Screenshots) until stopped. Start it in the background with its output in a file and wait in one command that ends at the last line it prints, `until grep -qE '^Stop it with|Error' <file>; do sleep 1; done`; that line names the `kill` that stops it. Drive the pages it lists with `openChrome` from `scripts/chrome.ts`, imported by its full path into a script in the scratchpad, as that file's header shows. Claude in Chrome is for a person watching, or for orbiting and zooming a 3D view, with `pnpm dev`:

1. Set up as `README.md`'s Getting started says, with `pnpm dev > <scratchpad>/dev.log 2>&1` in the background; it serves http://localhost:3000. A second `pnpm dev` exits at once with `Found another Vite dev process`, which only its log shows. Stop a server by its port, `kill $(lsof -tiTCP:<port> -sTCP:LISTEN)`: vite runs under a resolved path that `pkill -f` misses, and a server left running answers in place of the next one.
2. Save the sample Home with `pnpm seed`, as `README.md` says. It prints the path and name of each of its pages, as `pagesOf` in `scripts/home-pages.ts` lists them.
3. The server is ready when `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000<path>` prints `200` for a path `pnpm seed` printed; that first request also warms it up. On a 500, read `<scratchpad>/dev.log`.
4. The server renders each page in full, `aria-current` included, and redirects a URL whose search param a route rejects to the URL without it, so `curl` shows both before any script runs. The dev database may hold a developer's own Homes, so the markup a PR quotes comes from the HTML `pnpm screenshot` saves (Screenshots), whose database holds only the sample Home. What a person sees takes a browser, as the page may change once it hydrates: for `/seed` the server sent DryFit's shell around an empty page, and the browser then showed the not-found page (#394). A page takes input only once it hydrates: until its 3D view has drawn, a click on a control such as the sidebar's trigger does nothing.
5. To drive a git ref by hand, such as for before screenshots orbited to a surface the fixed camera cannot see, serve it with `pnpm screenshot <scratchpad>/<dir> <ref> --serve` and open the URLs it prints.
6. To instrument a dependency, such as with a probe in R3F, edit its prebundled copy in `node_modules/.vite/deps` and restart the server: until then it serves the copy it holds in memory.
7. `curl` and `pnpm screenshot` load each page fresh. To see a 3D view draw again with what it kept from before, as a change to what it draws needs, reach its page by a link from another state of the same page, such as another Furnishing of its Room.
8. To check a server route, such as what `/seed` answers, give `--serve` the token: `SEED_TOKEN=<token> pnpm screenshot <scratchpad>/<dir> [ref] --serve`.
9. To list the requests a page made, such as for a claim that none leaves its origin, read `performance.getEntriesByType('resource')` in the page: it holds up to 250 of the page's own requests, none a worker makes, while Claude in Chrome's network log records only from its first read.

## Against the image

The built image, not a dev server, shows what only the build has: a package the server needs at runtime, as the image drops dev dependencies, and what `src/server.ts` does only in production, such as applying migrations and stopping on a signal. CI already checks that it starts on an empty database and stops.

With Postgres running (`docker compose up -d --wait`), give the image, its container and its database the ticket's number, as other agents share Docker and Postgres, and delete all three once done:

```sh
docker build -q -t dryfit-<ticket> .
docker exec dryfit-db-1 createdb -U dryfit dryfit_<ticket>
docker run -d --name dryfit-<ticket> -p 127.0.0.1:0:3000 -e SEED_TOKEN=<token> \
  -e DATABASE_URL=postgres://dryfit:dryfit@host.docker.internal:5432/dryfit_<ticket> dryfit-<ticket>
timeout 60 sh -c 'until [ "$(docker inspect -f {{.State.Health.Status}} dryfit-<ticket>)" = healthy ]; do sleep 1; done'
SEED_TOKEN=<token> pnpm seed --to "http://$(docker port dryfit-<ticket> 3000)" # The sample Home.
docker logs dryfit-<ticket>

docker rm -f dryfit-<ticket>
docker exec dryfit-db-1 dropdb -U dryfit dryfit_<ticket>
docker rmi dryfit-<ticket>
```

## Screenshots

Plan the runs before taking any:

- A branch that merges into an integration branch, such as a sub-issue's under `/implement-spec`, screenshots only the pages it changes, with `--only`. Every page, wide and narrow, light and dark, is taken once, on the integration branch's tip.
- A refactor that leaves the pages alone screenshots, at both refs, only the pages that run the code it changes, with `--only`, such as `--only=-with-,furnished` for the Room pages with a Furnishing and the Storey pages furnished, when it changes how Pieces get their boxes; when unsure which pages run it, it takes every page.
- A change to the app shell, the frame every page shares, such as the header or a sidebar, first probes: it screenshots `--only homes,page-not-found` at the before ref and in the working tree and compares the two. The start and not-found pages stay identical unless the change means to alter them. The full run follows once the probe passes; on a branch that merges into an integration branch the probe is the branch's whole run, and the full run is the integration branch's tip's.
- A `before` directory taken at the same ref with the same options is the before of every later comparison against that ref: reuse it.
- Every page of a ref, wide and narrow, takes about 2 minutes, light and dark side by side.
- Put the runs and the comparison into one background command and wait for its completion notice: one after the other, `pnpm screenshot <after> … && pnpm screenshot <before> <ref> … && pnpm screenshot <after> --compare <before>`, or, while nothing else loads the machine, both refs at once, `pnpm screenshot <after> … & a=$!; pnpm screenshot <before> <ref> … & b=$!; wait $a; ok=$?; wait $b && [ $ok = 0 ] && pnpm screenshot <after> --compare <before>`.

`pnpm screenshot <scratchpad>/<dir> [ref]` screenshots every page of the sample Home in the working tree or at the ref, one image named after what each page shows, such as `study-with-sideboards.png` for the Study with its Furnishing Sideboards. Where two pages would share a name, such as those of two Rooms named Kitchen on different Storeys, each image is named after its page's path instead, such as `homes-sample-home-storeys-cellar-rooms-kitchen.png`. The comment at the top of `scripts/screenshot.ts` lists its options and what a run saves. It needs Postgres running (`docker compose up -d --wait`) and no dev server. Beyond that comment:

- Take the before screenshots a PR shows at `origin/main`, the ref a worktree's branch starts from and a local `main` may lag behind. A ref shows its own sample Home, so a sample Room a branch adds has no before screenshot.
- The script is the branch's in a run at a ref too. So a branch that changes how `scripts/screenshot.ts` takes or names images runs its before screenshots from a checkout of the ref, as otherwise both sides show the change and `--compare` misses it: `git worktree add --detach <scratchpad>/main origin/main`, copy `.env` into it, run `pnpm install --frozen-lockfile --offline` there and, after the runs, `git worktree remove --force <scratchpad>/main`.
- It takes the pages `pnpm seed` prints (step 2), so a page every later run must show, such as one a new search param opens, enters `pagesOf` first; `--path` takes one that a single PR asks for.
- `--only floor-plan,attic-plan` takes the Ground floor's and the Attic's Plans alone. A part that starts with `-` is joined to the option by `=`, such as `--only=-with-`.
- A change to a page without Homes, Storeys or Rooms, or to the figure it shows, needs a run of its own, as the sample Home has all three: `--file` with a Home whose `storeys` are `[]`, and with one whose Storey's `rooms` are `[]`. The start page without a Home, which `--file` cannot show, comes from `--serve`: empty the run's own database, `docker exec dryfit-db-1 psql -U dryfit dryfit_screenshot_<pid> -c 'delete from home'` with the id its `kill` line names, and open the page as Hand checks says.
- A message key change shows its German with `--locale de`, a change to the page's colours its dark images with `--dark`.
- A page that renders the same gives the same bytes, so `--compare` is the differential run of a refactor that leaves the pages alone, and a PR quotes its counts. The exception is a page with a Draco-compressed model, which the sample Home has none of: its images may differ in their bytes while they look the same.

### When a run fails

- Read `<dir>/vite.log`; a failure of Chrome prints what Chrome wrote to stderr instead.
- A run whose Chrome ends, such as when macOS refuses to launch it (#168), or whose page takes more than 30 s to hydrate, or then to draw its 3D view, fails: rerun `pnpm screenshot`, once no other screenshot run is running.
- `<url> threw: <message>` is an uncaught error of the page itself, such as a failed hydration: fix it, as a rerun fails too.

### Reading the images

Read each image, or after `--compare` each one that differs or is new. Of more than 20 of these, read the sheets in `<dir>/sheets/` instead, and then alone each **Plan**, whose labels are too small on a sheet, and each image a sheet leaves in doubt. Judge what lies a few pixels apart, such as a ruler's tick and its number, on a `--clip`, as an image at its own size hides whether they touch. An image passes when it shows:

- **The start page:** the sample Home alone.
- **The not-found page:** its breadcrumb's link to the Homes, and below the header the ruler in a tangle over the message.
- **A Home page:** every Storey's surfaces in place, one above the other, standing in the ground at its Ground level, a green cutting mat with lines 1 m apart, which hides its cellar and lies under its ground floor's Floors. Cut away above a Storey, it shows only that Storey and those below it, still framed as the whole Home, the cellar seen through its hole in the ground.
- **A Storey page:** all its Rooms' surfaces in place. Its Plan shows every Room's Footprint in place with the Room's name inside, as the 3D view seen from above, not mirrored.
- **A Room page:** the Room's surfaces, not a blank canvas or an error page. Its Plan shows the Room alone, a ruler along each Wall, open at each Opening, the lengths of its edges, Openings and Stretches outside its Footprint, a Fixture's beside the Fixture, all clear of the page's edges and of the line below it, which gives its Floor area.
- **A page with a Furnishing:** each of its Pieces in place, as its Product's model, and as a box only when its Product has none; on a Plan, as an outline, which on a Room's Plan carries its Product's Name where it fits the outline's width. A box where the Product has a model is a finding to check on `pnpm dev`, except at a ref from before #266, whose pages do not tell that their 3D view or a model in it is still loading: take a page that shows such a box, or no 3D view at all, again with `--only`.
- **A Room's Plan with a Piece picked** (`-piece-`): that Piece filled yellow, and a yellow ruler to what is nearest in each direction in which it has a Distance, its length printed on it, which may cover another length or a Name. Without one picked, the line below the Plan of a Room with a Furnishing says that a Piece can be.
- **A `-narrow-details` image:** the page's details over it, such as the Furnishing's Name, what does not fit and its Products.

Each label `--compare` prints as lost by a Plan, such as a length, an area or a Product's Name, is a finding to put to the user, unless the change means to hide it. It counts a label that another covers as shown: look for one newly covered in the images that differ.

Show in the PR each image new or gone, and of `<dir>/compared/` one for each way the pages differ, wide and narrow where the two differ in their own way, with how many pages differ the same way and which, such as "26 images of the Rooms' 3D pages gain the switch". Start from the areas `--compare` prints: images that differ in the same one usually differ the same way, while one change to a 3D view gives each Room an area of its own. A ticket that names more images gets those too. What moves, on a page or in an SVG file, shows as the sheet `saveFrames` in `scripts/frames.ts` draws, its page opened with `openChrome`: `hasScripts: false` keeps it as the server renders it, such as while a 3D view loads, and `isReducedMotion: true` shows it to a person who asks for that. Put an image in as `![<what it shows>](<full path>)`, and pass that path with `--attach`, and the body file's with `--body-file`, to `gh pr create` or `gh pr edit`, each in full, without a shell variable. `--attach` uploads the image and swaps the path for its URL, at most 50 files a command: past that, attach the rest with `gh pr comment --attach`.

The camera looks from +x, −y and above, and every surface is drawn from the inside only, so a screenshot shows a surface only where its inside faces the camera. A sample Room meant to show a surface in a screenshot turns that surface's inside toward +x, −y or up where the model allows it: a Wall between two Rooms is no outside Wall, and an Opening in it appears in both Rooms. A surface whose inside must face away, such as a gable Window at the Room's +x end, is shown by orbiting to it by hand, as step 5 says for a ref. A Piece's front faces away from its edge, so one against an edge on the −y or +x side of its Room faces away from the camera: a sample Piece meant to show its front stands against an edge on the +y or −x side where its Room allows it, and otherwise shows it on a copy of the sample Home with that Piece turned 180°, written to a JSON file and screenshot with `--file`.
