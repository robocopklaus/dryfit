# Evidence runs

The run each of these changes shows in its PR.

## A refactor that claims no behaviour change

A differential run: the old and the new code on generated inputs, with every difference explained. For the Room schema, its surfaces and a Furnishing's boxes, run it with `pnpm diff-run <ref>`; for pages, screenshot them at both refs with `pnpm screenshot`, as the run-dryfit skill says, and compare the images byte for byte. For another function of a Room that a page reads, such as `planLengthsOf`, or one whose interface the refactor changes, so `diff-run` cannot call it at both refs, add a throwaway script. On the Rooms from `generateRooms` that `roomSchema` accepts, it compares what the page gets from the old code, loaded with `copySources` (`scripts/copy-sources.ts`), with what it gets from the new. `generateRooms` changes only numbers and lists, so the script sets a mark the function reads itself, as #426 marked parts Unmeasured at random to compare a Plan's lengths. `diff-run` checks no Room against another: for one reaching into a Room of a Storey above, run `pnpm evidence --only above-floor` at both refs, where a pair the versions judge differently is a disagreement in one of the two runs, or only counted within 1 mm of the boundary; at a git ref it prints the first three disagreements and counts the rest. For the other checks between Rooms, such as a Stair's counterpart, add a throwaway script that compares `wholeHomeSchema`. A refactor of code only scripts use may show instead the tests that cover it passing, unedited, at both refs; where no test covers it, the PR adds one first.

## A change to `diff-run`

The run that #113 explained, `pnpm diff-run 1668f1e^ 1668f1e`: 618 Rooms whose surfaces differ, 611 of them rejected and 7 accepted by both versions, with any change to that output explained.

## A geometric criterion, a computed length or the geometry library

A new or changed geometric criterion, as `docs/adr/0001-geometric-tolerance.md` defines one, shows a run in its PR against a brute-force reference that samples the criterion densely on generated Rooms, with every disagreement explained except within 1 mm of the 5 mm boundary. A change to the geometry library runs every brute-force reference in `scripts/` again, each shown in its PR with every disagreement explained as above: `pnpm evidence` runs them all and prints the PR's table. A fix to a criterion shows `pnpm evidence <ref>` too, which runs the references against the old code: one of them prints a disagreement there that is gone with the fix, and where none does, the PR first adds the case to a reference.

A new or changed length the domain layer computes from the geometry for a page to show, such as a Distance, shows the same run, its reference comparing lengths instead of verdicts, as `scripts/reference-distance.ts` does. One that is a plain difference of stored values, such as an edge's or a Stretch's, needs none.

The reference lives in `scripts/`, such as `scripts/reference-below-ceiling.ts`, so the next change to its criterion runs it again. For **No overlap**, probing at 4 and 6 mm varies the thickness and height judged and keeps how far a face counts, as `countedCeilingOver` in `scripts/reference-geometry.ts` does. Geometry a second reference needs too, such as a face's plane, moves into `scripts/reference-geometry.ts`, written apart from the geometry library. Generate the Rooms with `generateRooms` from `scripts/generate-rooms.ts`, or where it seldom gives the case, build them around it as `scripts/reference-ceiling-gaps.ts` does; a new reference joins the list in `scripts/evidence.ts`.

A criterion that compares measured points directly, approximating nothing, such as Coincide, or Lies inside or fits for an Opening inside the Wall it faces projected onto either of the two Walls, needs no reference run: dense sampling would only compute the same distances again. A change that only alters which items a criterion is checked on, such as which Ceiling faces, is not a changed criterion: it shows a differential run with every difference explained and updates the items `docs/adr/0001-geometric-tolerance.md` lists for that criterion.
