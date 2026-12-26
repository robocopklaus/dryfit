/** The part of a page `pnpm screenshot --clip` saves magnified beside its image, to judge what lies a pixel apart. */
import { z } from 'zod'

/** How many times as large as on the page its image shows it: Chrome draws it at that size, so it stays sharp. */
const scale = 4

/** `<x>,<y>,<width>,<height>`, in the pixels of the page's window, which are those of its image. */
export const clipSchema = z
  .string()
  .transform(text => text.split(',').map(Number))
  .pipe(z.tuple([z.int().min(0), z.int().min(0), z.int().positive(), z.int().positive()]))
  .transform(([x, y, width, height]) => ({ x, y, width, height, scale }))
export type Clip = z.infer<typeof clipSchema>
