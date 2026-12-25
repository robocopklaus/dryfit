# Identity directions

Three directions for DryFit's own look, each as a board and as the Living room's page of the sample Home, light and dark. A prototype to choose from, not for `main`; `shots/` shows all nine.

- **Model and tape** (`Main`, `Model*`): a grey-board model on cork. Tape marks a Piece's outline: blue where it is picked, red where it does not fit.
- **Folding ruler** (`Ruler*`): a ruler bent into a D. A Distance is drawn as the length of ruler that measures it.
- **Fits or not** (`Fits*`): a name fills its Piece's box exactly, and runs out of it where it does not fit.

The second round gives **Model and tape** more colour and takes the **Folding ruler** further; in all four, red and white barrier tape marks a Piece that does not fit, so it reads without its colour too:

- **Cutting mat** (`Mat*`): the green mat models are built on, ruled each 500 mm of the Room, and yellow tape with ticks each 100 mm.
- **Stage** (`Stage*`): ultramarine, and the neon tape that marks where furniture stands on a stage.
- **Coloured card** (`Card*`): blue walls on a pink base, a marigold ground and violet tape.
- **Folding ruler** (`RulerBoard`, `RulerRoom`, `RulerFigures`): the ruler lies as the Room's Walls, printed with their lengths and open at its Doors, and folds into a figure for each empty page.

The third takes up the **Folding ruler**, the direction picked:

- `RulerMotion`: nine segments of one length that turn only at their hinges, from `poses.py`. The ruler opens, lays out a room, shows an armchair block its door and folds into the D of DryFit; `shots/RulerMotion.png` shows its frames, which `filmtest.py` lays out as `film.html`.
- `RulerMatBoard`, `RulerMatRoom`: the ruler on the cutting mat, so yellow is left for what is picked or measured.

`colours.sh 2048 1216 80 ''` path-traces the second round's models from `model.c` in about a minute; it needs clang and Pillow, and first `rulertex.py <fonts>` for the ruler's print. The first round's `model-light.jpg` and `model-dark.jpg` come from an earlier `model.c`. `boards.py <fonts> <out>` writes the first round's artboards and `colours.py <fonts> <out>`, run after it, the second's, with the ruler's from `folding.py` and `motion.py`; they need fonttools and, from Google Fonts, `Archivo.ttf`, `Familjen.ttf` (both variable) and `Barlow-SemiBold.ttf`.
