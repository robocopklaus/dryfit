# The Plans on the cutting mat

A trial for #388 in the running app, not for `main`: the Plans on the mat, a folding ruler along the Walls of a Room's own Plan, a Distance as yellow ruler and barrier tape around a Piece that does not fit. It starts from the branch of #387 (#396) and holds Barlow at 5.3.1, as 6.0.0 was younger than pnpm's release-age policy allows.

The ruler, its ticks and the tape are in `-plan-ruler.tsx` beside `-plan-view.tsx`. `hard-cases.json` is a Home of Rooms the sample Home lacks: a notch, a bay, a Door at a re-entrant corner, a long hall and a toilet. See them with `pnpm screenshot <dir> --file prototypes/plan-ruler/hard-cases.json --only plan --narrow`. `shots/` shows both Homes.
