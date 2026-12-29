# DryFit

@CODING_STANDARDS.md

Typecheck with `pnpm typecheck`, not bare `tsc`, which fails on a new message key; its `oxlint` run shows early, through `max-lines`, whether a file must split. After adding, moving or deleting a route file, run `pnpm build` first: only Vite regenerates `src/routeTree.gen.ts`, and a stale one shows as type errors in the route.

Run a dependency's command with `pnpm exec`, such as `pnpm exec prettier --write <file>`: `npx` fails on `devEngines`.

Run one test file alone with `node --test <file>`, or with `pnpm test <file>`, which sets up the test database, if it touches the database, as `src/lib/db.server.test.ts` does. Run a page test, one that calls `serveHome`, with `node --env-file=.env --test <file>`, several files at once if need be, as `pnpm test` recreates the shared test database each time. For a subtest, run the whole file: `--test-name-pattern` with its name runs nothing and still reports a pass. After a change to a schema in `src/domain/`, run all its tests before you commit, `node --test 'src/domain/tests/*.test.ts'`, about 30 s: `home.test.ts` checks every value the sample Home holds. The full `pnpm check` takes one to two minutes.

Commit a prototype, also one tried in passing while grilling, to a `prototype/<name>` branch, push it and link it from its issue before you clean the working tree, so whoever builds the ticket can look it up. Name each file it adds beside a route or in `src/components/` `-prototype-<what>`: lint then lets pass its length, unnamed object types and literal text, and a test keeps it off `main`.

Keep a developer's own Homes and notes, in `local/` and in the dev database, and every figure or screenshot taken on them, such as a load time, out of commits, issues, PRs and their comments: use the sample Home or a made-up one instead. `local/` exists only in the main checkout, so an agent working in a worktree asks the user before editing it.

In a git worktree without `node_modules`, run `pnpm install --frozen-lockfile --offline`: otherwise `node --test` finds the main checkout's.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI as `docs/agents/issue-tracker.md` says: open it before you file an issue or read one, and `docs/agents/writing-tickets.md` before you grill an idea or an issue, or write or label a ticket. Read every ticket with its comments, using its **Read an issue** command: comments carry instructions added after filing.

### Triage labels

Category and state labels: see `docs/agents/triage-labels.md`.

### Pull requests

Open a PR only after `mattpocock-skills:code-review` has run on its branch; open it as a draft if it must go up earlier. The PR body and the report to the user both list each finding of that review the branch leaves unfixed, with the reason. A PR that still needs something done before it merges, such as removing what a sibling's merge leaves unused, stays a draft until that is done, then mark it ready: a condition in the body stops no merge (#445).

Before opening a PR for a sub-issue, read **Close a spec** in `docs/agents/issue-tracker.md`.

After opening a PR, wait for its CI with `gh pr checks <number> --watch` and report how it ended; rerun it while it says `no checks reported`, as the runs take some seconds to register.

Once a PR's CI is green, wait in the background for the user to merge it, then clean up without being asked, as `docs/agents/after-merge.md` says. Read it too when the user says a PR is merged.

A PR body shows each run `CODING_STANDARDS.md` (Tests) asks of its diff. Take these runs and the PR's screenshots after committing the review's fixes, and retake them after a later fix to the code they cover.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### shadcn

`.claude/skills/shadcn/` is shadcn-ui/ui's skill, pinned in `skills-lock.json`, with one line changed, so `pnpm dlx skills check` reports it as changed: its `!` line runs `pnpm dlx` where upstream runs `npx`, which aborts the skill. Update it with `DO_NOT_TRACK=1 pnpm dlx skills update shadcn`, then set that line to `pnpm dlx` again.
