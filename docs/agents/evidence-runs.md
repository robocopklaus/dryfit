# Evidence runs

The run each of these changes shows in its PR.

## A refactor that claims no behaviour change

A refactor that claims no behaviour change shows a differential run in its PR: the old and the new code on generated inputs, with every difference explained. For the Room schema, its surfaces and a Furnishing's boxes, run it with `pnpm diff-run <ref>`; for pages, screenshot them at both refs with `pnpm screenshot`, as the run-dryfit skill says, and compare the images byte for byte. A refactor of code only scripts use may show instead the tests that cover it passing, unedited, at both refs; where no test covers it, the PR adds one first.

## A change to `diff-run`

A change to `diff-run` shows in its PR the run that #113 explained, `pnpm diff-run 1668f1e^ 1668f1e`: 618 Rooms whose surfaces differ, 611 of them rejected and 7 accepted by both versions, with any change to that output explained.

## A geometric criterion or the geometry library

A new or changed geometric criterion, as `docs/adr/0001-geometric-tolerance.md` defines one, shows a run in its PR against a brute-force reference that samples the criterion densely on generated Rooms, with every disagreement explained except within 1 mm of the 5 mm boundary. The reference lives in `scripts/`, such as `scripts/reference-below-ceiling.ts`, so the next change to its criterion runs it again. A change to the geometry library runs every brute-force reference in `scripts/` again, each shown in its PR with every disagreement explained as above. Geometry a second reference needs too, such as a face's plane, moves into `scripts/reference-geometry.ts`, written apart from the geometry library. Generate the Rooms with `generateRooms` from `scripts/generate-rooms.ts`. A criterion that compares measured points directly, approximating nothing, such as Coincide, or Lies inside or fits for an Opening inside the Wall it faces projected onto either of the two Walls, needs no reference run: dense sampling would only compute the same distances again. A change that only alters which items a criterion is checked on, such as which Ceiling faces, is not a changed criterion: it shows a differential run with every difference explained and updates the items `docs/adr/0001-geometric-tolerance.md` lists for that criterion.
