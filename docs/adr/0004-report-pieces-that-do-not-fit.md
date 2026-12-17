# Report a Piece that does not fit instead of rejecting it

Everything else DryFit checks is rejected on save: a **Room**, **Storey** or **Home** that breaks a rule is not saved. A **Furnishing** is different: it is a plan being tried, and whether a **Piece** fits, such as a sideboard under a sloping **Ceiling** or beside a column, is the question the person asks DryFit. Rejecting the **Furnishing** would withhold the answer until the person had already found it. So a **Piece** that does not fit is saved, and DryFit reports where it fails:

- The **Room**'s page marks each such **Piece** in its **Furnishing** and lists what it runs into.
- `pnpm check-home` prints each as a warning and still exits with 0, so the post-merge hook does not fail on a plan.
- `pnpm seed` saves the **Furnishing** all the same.

A **Piece** fails to fit when it reaches out of its **Room**'s **Footprint**, above its **Ceiling**, into a **Fixture** or into another **Piece** of its **Furnishing**, by the criteria ADR 0001 lists for **Pieces**. Input that says nothing meaningful is still rejected, as any other shape issue: a **Piece** naming no **Product** of its **Home**, an edge its **Footprint** lacks, or a **Product** whose 3D model differs from its width, depth or height by more than 10 mm, which catches a model in metres where millimetres were meant.

## Consequences

Whether a **Piece** fits is worked out where it is shown, in the domain layer, not stored: loading only reshapes rows (ADR 0002). A **Room** measured again later shows its **Pieces**' new conflicts at once, and a **Piece**, placed relative to an edge of its **Footprint**, moves with that edge.

## Considered Options

- **Reject on save, like a Room's geometry**: a **Furnishing** that shows the problem could not be saved, so the person could not look at it in 3D to see how far the sideboard reaches into the slope.
- **Report only in `check-home`**: the conflict would be text without a picture, and the **Room**'s page would show a **Piece** passing through a column as though nothing were wrong.
- **Not check at all**: the 3D view shows overlaps, but a 4 cm overlap with a sloping **Ceiling** behind a sideboard is easy to miss, and that is what DryFit is for.
