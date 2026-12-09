# DryFit

@CODING_STANDARDS.md

Run `pnpm exec oxlint` beside every `tsc`: `max-lines` decides early whether a file must split. In a fresh worktree, run `pnpm build` before the first `tsc`: it generates the `src/paraglide` that `tsc` reads.

Before the first `tsc` in a checkout without `src/paraglide`, such as a fresh worktree, run `pnpm build`: it generates the messages `tsc` resolves.

Keep the contents of `local/`, a developer's own Homes and notes, out of commits, issues, PRs and their comments; show a problem on the sample Home instead.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI as `docs/agents/issue-tracker.md` says: open it before you file an issue or read one. Read every ticket with its comments, using its **Read an issue** command: comments carry instructions added after filing.

### Triage labels

Category and state labels: see `docs/agents/triage-labels.md`.

### Pull requests

Open a PR only after `mattpocock-skills:code-review` has run on its branch; open it as a draft if it must go up earlier.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
