# Identity directions

Three directions for DryFit's own look, each as a board and as the Living room's page of the sample Home, light and dark. A prototype to choose from, not for `main`; `shots/` shows all nine.

- **Model and tape** (`Main`, `Model*`): a grey-board model on cork. Tape marks a Piece's outline: blue where it is picked, red where it does not fit.
- **Folding ruler** (`Ruler*`): a ruler bent into a D. A Distance is drawn as the length of ruler that measures it.
- **Fits or not** (`Fits*`): a name fills its Piece's box exactly, and runs out of it where it does not fit.

`render.sh light 2048 1216 80 model-light.jpg` path-traces the model from `model.c`; it needs clang and Pillow. `boards.py <fonts> <out>` writes the artboards; it needs fonttools and, from Google Fonts, `Archivo.ttf`, `Familjen.ttf` (both variable) and `Barlow-SemiBold.ttf`.
