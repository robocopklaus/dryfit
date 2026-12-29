# Report a Piece that does not fit instead of rejecting it

Everything else DryFit checks is rejected on save: a **Room**, **Storey** or **Home** that breaks a rule is not saved. A **Furnishing** is different: it is an idea being tried, and whether a **Piece** fits, such as a sideboard under a sloping **Ceiling** or beside a column, is the question the person asks DryFit. Rejecting the **Furnishing** would withhold the answer until the person had already found it. So a **Piece** that fails a criterion ADR 0001 lists for **Pieces** is saved, and DryFit reports where it fails:

- The **Room**'s page marks each such **Piece** of the shown **Furnishing**, in 3D and on its **Plan**, and lists what it runs into, what it blocks and what its **Clearance** runs into, or, where one free side would do, only that neither is free.
- The **Room**'s page counts these conflicts for each of its **Furnishings**; its **Storey**'s and its **Home**'s page count them for its **Chosen Furnishing** alone and list none.
- `pnpm check-home` prints each as a warning and exits with 0, as a **Furnishing** that does not fit yet is no error in the file.
- `pnpm seed` saves the **Furnishing** all the same.

Input that means nothing is still rejected, as any other input error: a **Piece** naming no **Product** of its **Home**, or an edge its **Room**'s **Footprint** lacks. So is a **Product** whose 3D model differs from its width, depth or height by more than 10 mm: no criterion of ADR 0001, but a check that the model is the **Product** in the right unit, as a model in metres where millimetres were meant is a thousand times off, while makers round their sizes by a few millimetres.

## Considered Options

- **Reject on save, like a Room's geometry**: a **Furnishing** that shows the problem could not be saved, so the person could not look at it in 3D to see how far the sideboard reaches into the slope.
- **Report only in `check-home`**: the conflict would be text without a picture, and the **Room**'s page would show a **Piece** passing through a column as though nothing were wrong.
- **Not check at all**: the 3D view shows overlaps, but 40 mm of a sideboard in a sloping **Ceiling** behind it is easy to miss, and that is what DryFit is for.
