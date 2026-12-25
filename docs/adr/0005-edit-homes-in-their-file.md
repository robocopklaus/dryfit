# Homes are edited in their file, DryFit only shows them

A **Home** is written as a JSON file and saved with `pnpm seed`. The app shows it, on a screen and later in a mixed-reality headset, and changes nothing in it. The person furnishing a **Room** says what should change, an agent such as Claude changes the file, and the app shows the result. The file stays the one source of truth: there is no second state to reconcile, and the history of a **Home** is its file's history in git.

What the app owes the person instead is the words to say it with: which **Piece** they look at, its sizes, its **Distances** and what it runs into, so "20 cm to the left" is enough to change the file.

## Considered Options

- **An editor in the browser**, in which **Pieces** are dragged and **Rooms** drawn. The interior planner DryFit follows had one. It would be the largest single part of the app, and an edit saved in the database makes the file stale, which `pnpm seed` can only refuse to overwrite.
- **Moving Pieces in the headset**, which that planner had too. It was soon set to open for looking only, as a **Room** was prepared at the desk and looked at in place. Writing from the headset would bring back the second state, and with it keeping several viewers in step.
- **Editing in the app and exporting the file**: the file would then hold what the app wrote and no longer what a person meant, such as why a **Piece** stands where it does.

## Consequences

- The app has one way data enters it: a whole **Home** saved from its file. `pnpm save` stays for a single part, and the next `pnpm seed` refuses until the file holds that change.
- A viewer needs only to learn that a **Home** was saved anew, never to send a change back.
- The domain layer stays safe to run in the browser (ADR 0002), as the pages compute there what they show.
