# Domain Docs

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name, an identifier, a comment), use the term as defined in `GLOSSARY.md`, in place of any word its _Avoid_ line lists, such as `stove` for a **Plinth**. Such a word stays free for anything else: `outline` may name a **Fixture**'s outline, never a **Footprint**. Such a word may also say which one of a term's kind is meant, as the glossary's own examples do: the sample **Plinth** is a tiled stove.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding.
