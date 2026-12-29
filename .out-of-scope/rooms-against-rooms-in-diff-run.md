# Checks between Rooms in `diff-run`

`pnpm diff-run` compares two versions on one **Room** at a time. It does not compare `wholeHomeSchema`, so it leaves out what is checked between **Rooms**, such as one reaching into a **Room** of a **Storey** above, two **Footprints** of one **Storey** overlapping, or an **Opening** or a **Stair** and its counterpart.

## Why this is out of scope

**For a Room reaching into a Room of a Storey above, `pnpm evidence` tells it already.** It judges `wholeHomeSchema` against the brute-force reference `scripts/reference-above-floor.ts`, on the working tree or, with `pnpm evidence <ref>`, on the code at a ref. As long as both versions accept the same **Rooms** on their own, both runs take the same pairs. Where the versions then judge a pair differently, one of them is wrong, so that version's run counts it as a disagreement, or as within 1 mm of the 5 mm boundary. It prints the disagreements, at a ref the first three. These limits are accepted. The reference also tells which version is right, which a differential run cannot.

A trial compared `wholeHomeSchema` before and after #351, which changed that criterion, on pairs placed as the reference places them:

| pairs                           | judged differently | clear of the boundary | within 1 mm of it |
| ------------------------------- | ------------------ | --------------------- | ----------------- |
| 1500, those the reference takes | 2                  | 1                     | 1                 |
| 20 000                          | 15                 | 9                     | 6                 |

All 15 were rejected before and are accepted since. `pnpm evidence 75461ab^` prints the clear one of the first 1500. To look at more pairs at both refs, raise the reference's `count` in `scripts/evidence.ts`, and `caseLimit` there to see each.

**For the other checks, a throwaway script does.** They have no reference, only tests, and a change to them is rare. `docs/agents/evidence-runs.md` asks for such a script where `diff-run` cannot compare a function; the trial's took about 30 lines.

**Building it costs more than it gives.** `scripts/diff-run.ts` steers its three comparisons by flags, so a fourth would first need its grouping, counting and printing moved into a module of their own, which is not worth doing for its own sake. It would also have to skip refs from before `wholeHomeSchema`, which needs no answer now.

It is worth another look once changes to the checks without a reference become frequent.

## Prior requests

- #353: "Compare Rooms of different Storeys in diff-run"
