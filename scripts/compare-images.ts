/** Compares the images of two screenshot runs, for `pnpm screenshot <dir> --compare <before-dir>`. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The names of the images in each group, sorted. */
export interface Comparison {
  /** In both runs, with the same bytes. */
  identical: string[]
  /** In both runs, with other bytes. */
  different: string[]
  /** Only in the run after. */
  new: string[]
  /** Only in the run before. */
  gone: string[]
}

/** The `.png` files in the directory, sorted: a run also leaves `vite.log` there. */
const imagesIn = (directory: string): string[] =>
  readdirSync(directory)
    .filter(name => name.endsWith('.png'))
    .toSorted()

/** The images of the runs into the two directories, grouped by whether and how they differ. */
export const compareImages = (before: string, after: string): Comparison => {
  const beforeImages = imagesIn(before)
  const afterImages = imagesIn(after)
  const kept = afterImages.filter(name => beforeImages.includes(name))
  const isIdentical = (name: string): boolean =>
    readFileSync(join(before, name)).equals(readFileSync(join(after, name)))
  return {
    identical: kept.filter(isIdentical),
    different: kept.filter(name => !isIdentical(name)),
    new: afterImages.filter(name => !beforeImages.includes(name)),
    gone: beforeImages.filter(name => !afterImages.includes(name))
  }
}
