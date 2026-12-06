# Coding standards

> "Perfection is achieved, not when there is nothing more to add, but when there is nothing left to take away." (Antoine de Saint-Exupéry)

Less code is better than more code. Prefer deleting over adding, the simplest solution that works over a general one, and the standard library or an existing dependency over new code. Don't add abstractions, options or layers for needs that don't exist yet.

Write everything in English: code, identifiers, comments, docs, commits, PRs and issues.

Group code by module, not by layer: one folder per module under `src/`, named with a `GLOSSARY.md` term, with `index.ts` as its public interface. Shared infrastructure (`db.ts`), framework folders and generated code live outside modules. A new module gets its own `no-restricted-imports` pattern in `.oxlintrc.json`.

## TypeScript

- Build with functions, plain objects and factory functions. A class is the exception for cases that need one, such as a custom `Error` subclass.
- Give every object shape a name: declare an `interface` and reference it, also in generic arguments, instead of writing an object type literal inline.
- Prefix boolean names with `is`, `has`, `should`, `can`, `will` or `did` (`isOpen`, `hasError`), also for functions that return a boolean (`isSimple`). Destructured booleans keep their source name.
- Name type parameters `T` or `T` plus a PascalCase word (`TItem`, `TResult`).

## UI and text

Render user-facing text via `m.<key>()` (Paraglide), with the key added to every `messages/{locale}.json` (base locale `en`). `pnpm check` enforces matching camelCase keys.

Build UI from shadcn/ui components: add them with `pnpm dlx shadcn@latest add <component>` instead of hand-writing primitives. The generated files in `src/components/ui/` are ours to adapt.

## Validation

Validate untrusted input (server function input, form data, environment variables, external API responses) with a Zod 4 schema. A schema reports a problem a user can fix by a camelCase code as its message, such as `footprintMustNotIntersectItself`; the UI renders it as `m[code]()`, with the code as a key in every `messages/{locale}.json`. Zod's built-in messages are for logs and developer errors; the UI renders the issues a user can fix from their `code` and bounds. Leave Zod's global `z.config()` locale unset: it is shared across concurrent requests in different locales.

## Tests

Test a module through its `index.ts`, the agreed seam for every function it exports.

Assert a rejected input by every issue it produces, path and message, through one shared helper per test file.

Test each geometric criterion on both sides of the Tolerance as `docs/adr/0001-geometric-tolerance.md` sets out.

A refactor that claims no behaviour change shows a differential run in its PR: the old and the new code on generated inputs, with every difference explained. For the Room schema, run it with `pnpm diff-run <ref>`.

A new or changed geometric criterion shows a run in its PR against a brute-force reference that samples the criterion densely on generated Rooms, with every disagreement explained except within 1 mm of the 5 mm boundary. Generate the Rooms with `generateRooms` from `scripts/generate-rooms.ts`. A change that only alters which items a criterion is checked on, such as which Ceiling faces, is not a changed criterion: it shows a differential run with every difference explained.

## Commits and PRs

Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org/) with a lowercase subject, e.g. `feat: add workout log`. PRs are squash-merged, so the PR title becomes the commit on `main`.
