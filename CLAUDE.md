# DryFit

## Guidelines

> "Perfection is achieved, not when there is nothing more to add, but when there is nothing left to take away." (Antoine de Saint-Exupéry)

Less code is better than more code. Prefer deleting over adding, the simplest solution that works over a general one, and the standard library or an existing dependency over new code. Don't add abstractions, options or layers for needs that don't exist yet.

Write everything in English: code, identifiers, comments, docs, commits, PRs and issues.

Never hardcode user-facing text in components: add it to every `messages/{locale}.json` (base locale `en`) and render it via `m.<key>()` (Paraglide). `pnpm check` enforces matching camelCase keys.

Build UI from shadcn/ui components: add them with `pnpm dlx shadcn@latest add <component>` instead of hand-writing primitives. The generated files in `src/components/ui/` are ours to adapt.

Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org/), e.g. `feat: add workout log`. PRs are squash-merged, so the PR title becomes the commit on `main`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `robocopklaus/dryfit`, managed via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
