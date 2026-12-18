# DryFit

@CODING_STANDARDS.md

Typecheck with `pnpm typecheck`, not bare `tsc`, which fails on a new message key; its `oxlint` run shows early, through `max-lines`, whether a file must split. After adding or moving a route file, run `pnpm build` first: only Vite regenerates `src/routeTree.gen.ts`, and a stale one shows as type errors in the route.

Run one test file alone with `node --test <file>`, or with `pnpm test <file>`, which sets up the test database, if it touches the database, as `src/lib/db.server.test.ts` does.

Keep the contents of `local/`, a developer's own Homes and notes, out of commits, issues, PRs and their comments; show a problem on the sample Home instead. `local/` exists only in the main checkout, so an agent working in a worktree asks the user before editing it.

In a git worktree without `.env`, copy the main checkout's: `cp "$(git rev-parse --path-format=absolute --git-common-dir)/../.env" .env`.

In a git worktree without `node_modules`, run `pnpm install --frozen-lockfile --offline`: otherwise `node --test` finds the main checkout's.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI as `docs/agents/issue-tracker.md` says: open it before you file an issue or read one. Read every ticket with its comments, using its **Read an issue** command: comments carry instructions added after filing.

### Triage labels

Category and state labels: see `docs/agents/triage-labels.md`.

### Pull requests

Open a PR only after `mattpocock-skills:code-review` has run on its branch; open it as a draft if it must go up earlier.

A PR for a spec's last open sub-issue closes the spec too, as `docs/agents/issue-tracker.md` says under **Close a spec**.

A PR body shows each run `CODING_STANDARDS.md` (Tests) asks of its diff.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### shadcn

`.claude/skills/shadcn/` is shadcn-ui/ui's skill, pinned in `skills-lock.json`, with one line changed, so `pnpm dlx skills check` reports it as changed: its `!` line runs `pnpm dlx` where upstream runs `npx`, which fails on `devEngines` here and so aborts the skill. Update it with `DO_NOT_TRACK=1 pnpm dlx skills update shadcn`, then set that line to `pnpm dlx` again.
