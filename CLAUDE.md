# DryFit

@CODING_STANDARDS.md

Run `pnpm exec oxlint` beside every `tsc`: `max-lines` decides early whether a file must split.

Run a test file of `src/domain/` or `src/lib/geometry/` alone with `node --test <file>`; the rest need `pnpm test`'s test database.

Keep the contents of `local/`, a developer's own Homes and notes, out of commits, issues, PRs and their comments; show a problem on the sample Home instead. `local/` exists only in the main checkout, so an agent working in a worktree asks the user before editing it.

In a git worktree without `.env`, copy the main checkout's: `cp "$(git rev-parse --path-format=absolute --git-common-dir)/../.env" .env`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI as `docs/agents/issue-tracker.md` says: open it before you file an issue or read one. Read every ticket with its comments, using its **Read an issue** command: comments carry instructions added after filing.

### Triage labels

Category and state labels: see `docs/agents/triage-labels.md`.

### Pull requests

Open a PR only after `mattpocock-skills:code-review` has run on its branch; open it as a draft if it must go up earlier.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
