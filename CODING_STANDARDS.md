# Coding standards

> "Perfection is achieved, not when there is nothing more to add, but when there is nothing left to take away." (Antoine de Saint-Exupéry)

Less code is better than more code. Prefer deleting over adding, the simplest solution that works over a general one, and the standard library or an existing dependency over new code. Don't add abstractions, options or layers for needs that don't exist yet.

Write everything in English: code, identifiers, comments, docs, commits, PRs and issues.

Name code, tests and comments as `docs/agents/domain.md` says under **Use the glossary's vocabulary**.

Group code by layer, not by module (`docs/adr/0002-layers.md`):

- `src/domain/` holds the model in `GLOSSARY.md` terms, mainly Zod schemas, and must run in the browser. A type that only groups or tags `GLOSSARY.md` terms needs no `GLOSSARY.md` entry of its own. The files of `src/domain/` are named in the singular, after what each models, such as `room.ts` or `issue.ts`, even where their functions take or return a list, such as `surfacesOf` in `surface.ts`. It imports nothing from outside itself but packages that run in the browser and the geometry library, and its `index.ts` is its only public interface. Its tests may also import Node built-ins and the test material in `scripts/`, such as the sample data and `generateRooms`, but nothing that needs a database. Code phrased only in `GLOSSARY.md` terms belongs here even when only a page uses it, such as placing a Room's surfaces in its Home's frame.
- `src/lib/` holds shared code, such as the database layer in `db.server.ts` and its tables in `tables.server.ts`, and the geometry library in `geometry/`. The geometry library must run in the browser, takes the tolerance as an argument and names no `GLOSSARY.md` term; criteria phrased in those terms stay in the domain layer. Its `index.ts` is its only public interface. Its tests may also import Node built-ins.
- Routes and components use both and live outside the layers, where Colocation below places them. Framework folders, generated code and `scripts/` live outside the layers too: code only scripts use stays in `scripts/`, such as `scripts/reference-below-ceiling.ts`, even when it is phrased in `GLOSSARY.md` terms.

A file that may only run on the server carries `.server.` in its name, so TanStack Start keeps it out of the client bundle. `.oxlintrc.json` enforces the boundaries of the domain layer and the geometry library, as the framework does not check packages, and `scripts/lint-boundary.test.ts` pins where those boundaries lie.

Split a file that outgrows `max-lines` (`.oxlintrc.json`) along `GLOSSARY.md` terms; the geometry library, which names none, splits into what lies in the plane and what lies in space.

## Colocation

Outside the layers, code lives where it is used (`docs/adr/0003-colocation.md`). It starts in the route file that uses it. When a second file uses it, or the route file splits as `max-lines` demands, it moves into a file beside the route whose name starts with `-`, in the nearest directory of the route tree that holds every file using it now, and it moves up or down as they come and go; its tests move with it and never count. Where that directory is `src/routes/`, it lives in `src/components/`, and a component there counts as `src/routes/` for what it uses. A route stays a dotted file until something lives beside it, then becomes a directory. `dryfit/colocated-import` reports a reference to a `-` file from outside its directory, and `scripts/colocation.test.ts` a file that lies higher than the files using it need, or that nothing uses. `src/components/ui/` stays where shadcn's CLI writes it.

## TypeScript

- Build with functions, plain objects and factory functions. A class is the exception for cases that need one, such as a custom `Error` subclass.
- Give every object shape a name: declare an `interface` and reference it, also in generic arguments, instead of writing an object type literal inline.
- Prefix boolean names with `is`, `has`, `should`, `can`, `will` or `did` (`isOpen`, `hasError`), also for functions that return a boolean (`isSimple`). Destructured booleans keep their source name, and so does a command-line flag's value (`values.replace` for `--replace`), and so do the boolean properties of an interface that mirrors a shape from outside: shadcn's props in `src/components/ui/` (`defaultOpen`).
- Name type parameters `T` or `T` plus a PascalCase word (`TItem`, `TResult`).

## UI and text

Render user-facing text via `m.<key>()` (Paraglide), with the key added to every `messages/{locale}.json` (base locale `en`). `pnpm check` enforces matching camelCase keys. Format a number shown to the user in the page's locale with `Intl.NumberFormat`; a unit it lacks, such as m², comes from a message key that takes the formatted number, such as `"{area} m²"`. A size in millimetres groups its digits only from five digits on (`useGrouping: 'min2'`), so a 1200 mm size reads `1200` in every locale.

Build UI from shadcn/ui components: add them with `pnpm dlx shadcn@latest add <component>` instead of hand-writing primitives. The generated files in `src/components/ui/` are ours to adapt: each keeps only the components, props and variants the app uses, so it stays within `max-lines`; one that needs a removed part again gets it from the CLI.

A link styled as a button is a `Link` with `buttonVariants`, so it stays a link to assistive technology; `dryfit/link-styled-as-button` reports a `Button` that renders one.

A search param's default has one URL, the one without the param: a link to the default drops it, and the route redirects any value that means the default or names nothing to that URL, so exactly one link of a switch is current. `src/router.tsx` parses every search param as a string, so `dryfit/string-search-param` reports a schema in `validateSearch`, or one it names, that accepts no string, such as `z.literal(true)` for `z.literal('true')`.

A route's component stays mounted, its state with it, when its path params change. State a page starts afresh for each path, such as the Room page's right sidebar, open on each Room, comes from the route's `remountDeps` keyed by its path params; a change of search params, such as to another Furnishing, keeps it.

Pass a value prop of an R3F element or a drei control, such as a position or a `target`, as a tuple or a number, not as a three object built while rendering: R3F compares an object prop by reference and copies each new one in, undoing what the user changed since, such as a pan.

Measure a three object, such as its bounds with `Box3.setFromObject`, before R3F mounts it, in the `useMemo` that makes it: three measures in the world, so measuring a mounted object adds where it stands, once more on each render.

Check a claim about what a page renders, such as its markup, its roles or where a URL redirects, or about what a server route serves, such as a model's bytes, in the running app, as the run-dryfit skill (`.claude/skills/run-dryfit/SKILL.md`) says.

## Validation

Validate untrusted input (server function input, form data, environment variables, external API responses) with a Zod 4 schema. A schema bounds a number saved in its own column to the range the column holds, such as `z.int32()` for an `integer` column. A schema reports a problem a user can fix with a camelCase message key as its message, such as `footprintMustNotIntersectItself`; the UI that shows the problem renders it as `m[key]()` (see UI and text), and the key enters every `messages/{locale}.json` with that UI. A shape issue, a value of the wrong type, outside its bounds or of the wrong format (such as a name without a letter or digit), keeps Zod's own code; a check that reads more than one value reports the code `custom`, so a caller can tell the two apart by their `code`. Such a check runs once the shape is checked: a Room's in `checkCriteria` in `src/domain/room.ts`, such as a geometric criterion, a Storey's in `src/domain/storey.ts`, such as that no two of its Rooms overlap or share a Name, and a Home's in `src/domain/home.ts`, such as that no two of its Storeys share a Name. Zod's built-in messages are for logs and developer errors; a UI renders the built-in issues a user can fix from their `code` and bounds, and a format issue from the message key it carries. Leave Zod's global `z.config()` locale unset: it is shared across concurrent requests in different locales.

## Tests

Test the domain layer through its `index.ts`, without a database. Test an export of the geometry library that the domain layer does not use through the geometry library's `index.ts`. A test of the domain layer or the geometry library lies in a `tests/` directory beside its `index.ts`, such as `src/domain/tests/room.test.ts`, and not in `test/`, where `node --test` runs every file; any other test lies beside the file it tests, such as `src/lib/db.server.test.ts`. Tests and scripts share the sample Home in `scripts/sample-home.ts`, its Rooms and their parts in `scripts/sample-data.ts`, and its Products and Furnishings in `scripts/sample-furnishings.ts`: test material, not part of the model. A test changes a sample Room inside the sample Home with `sampleHomeWith` from `scripts/sample-home-with.ts`, which keeps the rest of the Home as it is. When `sample-data.ts` outgrows `max-lines`, a Storey's Rooms move into a file named after the Storey's Name, such as `scripts/sample-cellar.ts`, and the parts they share stay behind. Test the database layer through the functions `db.server.ts` exports, against the test database, and only for what the database adds: saving, loading and deleting.

Assert a rejected input by every issue it produces, path and message, through one shared helper per test file.

Test each geometric criterion on both sides of the Tolerance as `docs/adr/0001-geometric-tolerance.md` sets out.

A property test over generated input asserts what its output owes to the input it came from, such as heights within the Tolerance of the Ceiling's, or that a counterpart whose corners lie within the Tolerance is accepted, not only that the output is finite or does not throw. A generator that only one domain test file uses lives in that file, and moves to `scripts/` once a second file uses it.

A refactor that claims no behaviour change shows a differential run in its PR: the old and the new code on generated inputs, with every difference explained. For the Room schema, its surfaces and a Furnishing's boxes, run it with `pnpm diff-run <ref>`; for pages, screenshot them at both refs with `pnpm screenshot`, as the run-dryfit skill says, and compare the images byte for byte. A refactor of code only scripts use may show instead the tests that cover it passing, unedited, at both refs; where no test covers it, the PR adds one first.

A change to `diff-run` shows in its PR the run that #113 explained, `pnpm diff-run 1668f1e^ 1668f1e`: 618 Rooms whose surfaces differ, 611 of them rejected and 7 accepted by both versions, with any change to that output explained.

A new or changed geometric criterion, as `docs/adr/0001-geometric-tolerance.md` defines one, shows a run in its PR against a brute-force reference that samples the criterion densely on generated Rooms, with every disagreement explained except within 1 mm of the 5 mm boundary. The reference lives in `scripts/`, such as `scripts/reference-below-ceiling.ts`, so the next change to its criterion runs it again. A change to the geometry library runs every brute-force reference in `scripts/` again, each shown in its PR with every disagreement explained as above. Geometry a second reference needs too, such as a face's plane, moves into `scripts/reference-geometry.ts`, written apart from the geometry library. Generate the Rooms with `generateRooms` from `scripts/generate-rooms.ts`. A criterion that compares measured points directly, approximating nothing, such as Coincide, or Lies inside or fits for an Opening inside the Wall it faces projected onto either of the two Walls, needs no reference run: dense sampling would only compute the same distances again. A change that only alters which items a criterion is checked on, such as which Ceiling faces, is not a changed criterion: it shows a differential run with every difference explained and updates the items `docs/adr/0001-geometric-tolerance.md` lists for that criterion.

## Commits and PRs

Write commit messages and PR titles as [Conventional Commits](https://www.conventionalcommits.org/) with a lowercase subject, e.g. `feat: add workout log`. PRs are squash-merged, so the PR title becomes the commit on `main`.
