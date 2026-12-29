# Identity

How DryFit itself looks, moves and sounds. It is called Identity, as a **Brand** in `GLOSSARY.md` is the name a **Product** is sold under.

![The Living room's Plan in the sample Home, with the Armchair of Summer seating picked: the Walls are a white folding ruler on a green cutting mat](identity/room-page.png)

<!--
After a change that this picture shows, take the picture again and replace identity/room-page.png with the one PNG this saves in <dir>:
pnpm screenshot <dir> --path '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan&furnishing=summer-seating&piece=1'
-->

## Idea

A dry fit puts the parts together without glue, to see whether they fit. DryFit does so with a **Home**, at the two things such a trial takes: the **cutting mat** a model is built on and the **folding ruler** that measures it.

The ruler is the joke, and it always works: it measures something or shows something, and never decorates. On a page a person works on, it is a tool; it folds into a figure only where a page is empty.

## Logo

| File                                          | Use                                                           |
| --------------------------------------------- | ------------------------------------------------------------- |
| [`logo.svg`](identity/logo.svg)               | The name, on a light ground                                   |
| [`logo-on-mat.svg`](identity/logo-on-mat.svg) | The name, on the mat or a dark ground                         |
| [`mark.svg`](../src/mark.svg)                 | The D alone, for a favicon and anything else below 64 px high |

In the name, the D is a folding ruler of nine segments of one length, so it can fold into every other figure. The mark has five and no ticks, as ticks blur at its size.

## Colours

| Name         | Light     | Dark      | Use                                                                              |
| ------------ | --------- | --------- | -------------------------------------------------------------------------------- |
| Mat          | `#0f6b55` | `#0a4a3b` | The ground of a **Plan**                                                         |
| Mat, inside  | `#137259` | `#0d5746` | A **Footprint** on it                                                            |
| Mat, lines   | `#5f9f86` | `#3b7a66` | The mat's grid, its lines 1 m apart in the **Home**'s own scale                  |
| Mat, shaded  | `#0a4a3b` | `#062f26` | The left sidebar                                                                 |
| Page         | `#ffffff` | `#111d19` | The header and the right sidebar                                                 |
| Print        | `#1d2124` | `#eef3f0` | Text on a page                                                                   |
| Print, quiet | `#565d62` | `#a3b3ab` | Text that says less, on a page                                                   |
| Page, lines  | `#d3d7d9` | `#2c3f38` | Borders on a page                                                                |
| Ruler        | `#ffffff` | `#ffffff` | The ruler, with `#1d2124` for what is printed on it and `#b98a3c` for its hinges |
| Ruler yellow | `#f6c700` | `#f6c700` | What is current, picked or measured, with `#1d2124` on it, and the mark          |
| Barrier      | `#c4201d` | `#c4201d` | Barrier tape, with white: a **Piece** that does not fit                          |

- **Only the surroundings follow the theme.** The ruler, the yellow and the barrier tape keep their colours in the dark one, as the model in 3D does.
- **Text on the mat is white**, `#f1f3f4` in the left sidebar, and so is what a **Plan** draws on it, its **Fixtures** included. Yellow on the light mat is too weak for text, so there it is only ever a surface.
- **Red means one thing**: what does not fit. On a **Plan** and in a list it is striped red and white, so it reads without its colour, which is as dark as the mat; around a **Piece** hanging above the **Floor** the tape has gaps, as its outline is dashed. In 3D the **Piece** glows red and has red edges; the one picked is yellow and keeps only its red edges. The red numbers on a real folding ruler belong in pictures, such as the README's.
- **3D views keep their colours.** Their background stays neutral, white or `#0a0a0a` in the dark theme, as a green one would tint **Finishes** and **Products** to the eye. The ground around a **Home** is the mat, in its light colours in both themes, as it is part of the model.

## Type

Barlow, from `@fontsource/barlow`, whose letters come from road signs and number plates: 600 for headings, switches, the **Home**'s **Name** over the left sidebar, the current page in it, each **Room**'s **Name** in its **Storey**'s and its **Home**'s list, each **Furnishing**'s **Name** in its **Room**'s list and in the line below a phone's view, the **Name** and number of the **Piece** picked, in the right sidebar and in that line, each number of conflicts there, on a **Plan** the lengths and each **Room**'s **Name**, and in 3D the length of a **Distance**; 400 for everything else, a **Product**'s **Name** included, as a wider one would fit fewer **Pieces** on a **Plan**. Numbers have one width (`tabular-nums`), as Barlow's own vary. The sign `≈` lies in the package's `extra` subset, which it has from version 6 on.

## Ruler

- **On a Room's own Plan, the ruler lies along its Walls**, outside the **Footprint**. It says nothing about how thick a wall is.
- **It opens where the Wall does**, at each **Opening** in it, so each **Stretch** has a ruler of its own with its length printed on it. An **Open edge** has none.
- **Its hinges are where two Walls meet**, and only there. An end beside an **Opening** or an **Open edge** is round, without one. Where the **Wall** turns by more than 120° the two rulers do not meet, so each has a hinge of its own.
- **Its ticks measure**: one each 100 mm from the start of the **Wall** or the **Stretch**, a longer one each 500 mm. The 100 mm ones go where they would lie closer than 4 px.
- **A Distance is a length of yellow ruler** between the **Piece** and what is nearest to it, with the same ticks.
- **A Storey's Plan has the mat but no ruler**: neighbouring **Rooms** touch or lie a wall's thickness apart, so their rulers would overlap. Its lines stay plain.
- **In 3D only a Distance has one**, on a **Room**'s page, as a **Wall** there shows its **Finish**. It lies on the **Floor**, 120 mm broad and with all its ticks, also for a **Piece** that hangs, and is drawn over whatever stands there. Its length faces the person and keeps its size on screen, so it can be read from afar.

Its figures are a house where there are no **Homes**, a stair where a **Home** has no **Storeys**, a room with an open door where there are no **Rooms**, and a tangle for a page not found.

## Motion

The ruler's segments turn against each other only at its hinges, and keep one length, however near the view is; the ruler as a whole may turn too. It moves in two places: in [the film](identity/film.svg) at the top of the README, in which it opens, lays out a room and folds into the logo, and small, while a 3D view loads, where all hinges turn in step and the whole by half as much, so it stays level. Anywhere else, and wherever a person asks for reduced motion, it stands still.

## Voice

The picture may be funny; the words are exact. "Armchair blocks door 1" names the **Piece**, what is wrong and where, and that is all a message does. DryFit has no slogan and makes no puns, least of all about a problem.
