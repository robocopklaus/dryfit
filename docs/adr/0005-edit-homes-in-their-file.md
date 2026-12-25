# Homes are edited in their file, DryFit only shows them

The app shows a **Home**, on a screen and later in a mixed-reality headset, and changes nothing in it. The person furnishing a **Room** says what should change, an agent such as Claude changes the **Home**'s JSON file, `pnpm seed` saves it and the app shows the result. So there is no second state to reconcile with the file.

What the app owes the person instead is the words to say it with: which **Piece** they look at, its sizes, its **Distances** and what it runs into, so "20 cm to the left" is enough to change the file.

## Considered Options

- **An editor in the browser**, in which **Pieces** are dragged. An earlier planner of ours had one. It would be the largest single part of the app, and what it saves lives in the database alone: the next `pnpm seed` of the file replaces the **Furnishings** there without comparing them.
- **Moving Pieces in the headset**, which that planner had too. It was soon set to open for looking only, as a **Room** was prepared at the desk and looked at in place. Writing from the headset would bring the second state back, and with it keeping several viewers in step.

## Consequences

- A viewer needs only to learn that a **Home** was saved anew, never to send a change back.
- `pnpm save` still saves a single **Home**, **Storey** or **Room** past the file, for scripts; the app offers no such way.
