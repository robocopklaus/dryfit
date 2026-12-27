# Homes are edited in their file, DryFit only shows them

The app shows a **Home**, on a screen and later in a mixed-reality headset, and changes nothing in it. The person furnishing a **Room** says what should change, an agent such as Claude changes the **Home**'s JSON file, `pnpm seed` saves it and the app shows the result. So there is no second state to reconcile with the file.

What the app owes the person instead is the words to say it with: which **Piece** they look at, its sizes, its **Distances** and what it runs into, so "20 cm to the left" is enough to change the file.

## Considered Options

- **An editor in the browser**, in which **Pieces** are dragged. An earlier planner of ours had one. It would be the largest single part of the app, and what it saves lives in the database alone: the next `pnpm seed` of the file replaces it.
- **Moving Pieces in the headset**, which that planner had too. It was soon set to open for looking only, as a **Room** was prepared at the desk and looked at in place. Writing from the headset would bring the second state back, and with it keeping several viewers in step.
- **`pnpm seed` compares the file with the saved Home** and refuses when a saved value differs, as it did until #398. It cannot tell which of the two is newer, so it refused after every change to a **Room** in the file, the normal case, and `--replace`, the only way on, skipped it altogether. Comparing the saved **Home** with the one last seeded instead would let such a change through, but DryFit would have to keep that one, or the user pass the old file, and an older copy of the file would get through as well. Either comparison guards only against a value saved past the file, which nothing does since `pnpm save` is gone. The price is that an older copy of the file, or another **Home** of the same **Name**, replaces a newer **Home** without a word; the file can be seeded again.

## Consequences

- A viewer needs only to learn that a **Home** was saved anew, never to send a change back.
