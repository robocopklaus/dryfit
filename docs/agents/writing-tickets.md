# Writing a ticket

## Before and while grilling

- **Related tickets**: before grilling an idea that has no issue, list the titles of all open issues with `gh issue list --limit 200` and read each one it touches: a search for "release" and "deploy" missed #375, which publishes the image. Before grilling an issue, read the tickets it names and, for each criterion it touches, the ticket `docs/adr/0001-geometric-tolerance.md` cites with it, their Out of scope above all; a decision that lifts an Out-of-scope item says so and names its ticket. Before either, read the records in `.out-of-scope/`, which say what was turned down and why.
- **A cost that decides for or against an option**, such as how long it loads or what stops working, is checked first where it would arise, such as on the app's pages or in a variant of the prototype: #428's grilling ruled out 3D as slow without a measurement and 3D won once it was tried, and #481's said only a test had two links to one address, though a wide Room page has them too.

## The body

Shape a ticket from a grilling like #127: what to build, its decisions with their reasons, acceptance criteria, and out of scope split into what is ruled out and what is deferred, as **Follow-up work** says. Write each decision and acceptance criterion so that `CODING_STANDARDS.md`, which the review of its PR applies, agrees with it, and each criterion so that the PR's evidence can show it.

- **A criterion about what a page shows** names the sample Room or part that shows it, and names the part's edges by the corners its sample file in `scripts/` gives it, such as an edge whose length shows on a wide screen and is hidden on a narrow one, and when none does, the ticket asks for one in the sample data.
- **Something placed on a page** goes where each screen `pnpm screenshot` takes shows it, as `screens` in `scripts/screenshot.ts` sizes them.
- **A search param**: name each state of the page in which a valid value means the default, such as `empty=true` on a Storey without a Chosen Furnishing, and what the route then does there, as `CODING_STANDARDS.md` (UI and text) asks of a search param's default.
- **A loosened criterion**: name the largest deviation it then accepts and the largest the definition in `docs/adr/0001-geometric-tolerance.md` allows; where the first is larger, such as a gap of 15 mm against 10 mm (#349), the ADR records it as an accepted exception.
- **An existing function a decision names**: check that it does what the decision relies on, such as returning the sizes the ticket reads from it.
- **A limit a decision accepts**: check that it is what the code will do, and give it a criterion: #289 accepted that another open tab follows a picked theme only once it loads or navigates, but the first version followed only on a load, which no criterion covered.
- **A trial a decision rests on** runs the way the result will, such as on a freshly started server with several runs at once: #266's trial missed the pages a busy machine takes without their 3D view (#334). Where a ticket or a doc cites its figures, its script goes to a `prototype/` branch as `CLAUDE.md` says, so the review can run it again.
- **A library that replaces code of our own**: say what becomes of each time limit, retry and error message of the old code: #481's trial passed `pnpm check`, but hung for good on a page stuck in a loop.
- **A dependency the ticket removes**: say why it does not stay in the new setup: #480 dropped Drizzle with Postgres and never weighed it on SQLite.
- **A list of the tests the change breaks**, where a ticket gives one, comes from a full `pnpm test` on its trial, sample data included: #345's trial left out the database, and its list missed `scripts/seed-furnishings.test.ts`.
- **A criterion or a measurable decision the trial can show** is checked against its images before the text goes up, wide and narrow, a length or a Name in `<image>.labels.json`, what lies a few pixels apart on a `--clip`: #388 asked for `≈` on a 0.50 m Stretch on the narrow screen too, where the trial's own labels lacked it.
- **A text a decision words**, such as "No finish: Walls, Ceiling", stands there in every locale, so the user settles each before the build: #442 gave the English alone, and a German one of the build's own reached `main` unconfirmed.
- **A criterion about what a page lists, links to or keeps** asks for a test, as `CODING_STANDARDS.md` (Tests) says, not for `curl` or a hand check: #442 asked for those, and nothing on `main` held its list.
- **A criterion that asks for a test** names a change that turns the test red: #390 asked for one that each figure's segments have one length, which any nine angles pass, as the code builds a figure from its angles alone.
- **A measurable decision** gets a criterion: #388 decided that no tick of a ruler reaches its number, but the build's did.
- **A new ground beneath text or lines**: name each state in which something lies on it that no image shows, such as another Piece picked than a Furnishing's last, for an image with `pnpm screenshot <dir> --path`, or a hand check with `--serve` where it takes a key or the pointer, and try it on the trial: #388's trial left a column's length white on the yellow of a picked Armchair, which no image showed.
- **A file within 10 lines of `max-lines`**, on `main` or after the ticket's trial, that the ticket adds to: name what moves out of it and where to. #358's trial left `furnishing.ts` at 296 of 300, and the build had to split it unplanned.
- **A part two sibling tickets both stop using**: one of them owns its removal and is blocked by the other. #435 and #438 left a slot to "whichever lands second", were built at once, and it stayed on `main`.
- **A bug in a criterion**: list every issue `roomSchema` reports for its example Room, so a reader can tell whether the Room is valid apart from the bug.
- **Follow-up work**: when you file an issue that defers work without ruling it out, such as "the next ticket", file that work as its own issue too and reference it by number where the deferring issue mentions it.
- **An issue a retro files** goes up once the retro's own changes are written, and says what they leave open of it: #353 asked for what the same retro built minutes later.

## Before it is labelled

- **A draft that awaits confirmation** goes up at once as a comment on its issue that starts with `Draft, not confirmed:`, below the disclaimer where `/triage` asks for one, clear of what `CLAUDE.md` keeps out of issues, and moves into the body, with the label, once it is confirmed: a session's own files go with it, as #339's draft had when its build began.
- **A dependency a ticket adds or updates**: find the first version that has what the ticket relies on, and its release with `pnpm view <package> time --json`. pnpm and CI reject a version younger than a day, so the ticket names the version and, where it is that young, the time from which its PR can merge.
- **Before you ask the user to confirm a draft**, or give `ready-for-agent` to a ticket that had no draft, a subagent with a fresh context checks it against the code and the tests its decisions touch, the docs it cites and its sibling tickets, and each contradiction it finds is fixed, in the posted draft too, or listed under **Open**. A posted draft then starts with `Draft, checked, not confirmed:` instead, so that no other session checks all of it again. Only what changes after the check is checked again, before the label. #387 to #390 got the label first, and the check then found a test that one of them breaks.
