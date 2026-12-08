# DryFit

@CODING_STANDARDS.md

Run `pnpm exec oxlint` beside every `tsc`: `max-lines` decides early whether a file must split.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI. Read every ticket with its comments, using the **Read an issue** command in `docs/agents/issue-tracker.md`: comments carry instructions added after filing.

### Triage labels

Default vocabulary: categories `bug`, `enhancement`; states `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Pull requests

Open a PR only after `mattpocock-skills:code-review` has run on its branch; open it as a draft if it must go up earlier.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
