/** Compares the images of two screenshot runs, for `pnpm screenshot <dir> --compare <before-dir>`. */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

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

/** The `.png` files in the directory, sorted: a run also leaves its log, the pages' HTML and `compared/` there. */
const imagesIn = (directory: string): string[] =>
  readdirSync(directory)
    .filter(name => name.endsWith('.png'))
    .toSorted()

/** The images of the runs into the two directories, grouped by whether and how they differ. */
export const compareImages = (before: string, after: string): Comparison => {
  const beforeImages = imagesIn(before)
  const afterImages = imagesIn(after)
  const kept = afterImages.filter(name => beforeImages.includes(name))
  const identical = kept.filter(name => readFileSync(join(before, name)).equals(readFileSync(join(after, name))))
  return {
    identical,
    different: kept.filter(name => !identical.includes(name)),
    new: afterImages.filter(name => !beforeImages.includes(name)),
    gone: beforeImages.filter(name => !afterImages.includes(name))
  }
}

/** The width and height of a PNG, as its header gives them. */
const sizeOf = (file: string): [number, number] => {
  const header = readFileSync(file).subarray(16, 24)
  return [header.readUInt32BE(0), header.readUInt32BE(4)]
}

const captionHeight = 32
const gap = 10

/**
 * Writes each of the images, by its name, into `output` as the image before and the image after side by side, each under
 * a caption, so a PR shows a page's change in one image: `gh` uploads at most 50 files at a time. It empties `output`
 * first, so a composite of an earlier comparison does not stand in for one.
 */
export const composeImages = (before: string, after: string, names: string[], output: string): void => {
  rmSync(output, { recursive: true, force: true })
  mkdirSync(output, { recursive: true })
  const work = mkdtempSync(join(tmpdir(), 'compose-images-'))
  try {
    for (const name of names) {
      const sides: [string, string][] = [
        ['Before', join(before, name)],
        ['After', join(after, name)]
      ]
      const sizes = sides.map(([, file]) => sizeOf(file))
      const width = sizes.reduce((sum, [sideWidth]) => sum + sideWidth, gap)
      const height = Math.max(...sizes.map(([, sideHeight]) => sideHeight)) + captionHeight
      const figures = sides.map(
        ([caption, file]) =>
          `<figure style="margin:0"><figcaption style="height:${captionHeight}px;box-sizing:border-box;padding:6px 8px;background:#222;color:#fff">${caption}</figcaption><img src="${pathToFileURL(file).href}" style="display:block"></figure>`
      )
      const page = join(work, 'page.html')
      writeFileSync(
        page,
        `<!doctype html><body style="margin:0;display:flex;gap:${gap}px;align-items:flex-start;background:#888;font:600 16px sans-serif">${figures.join('')}</body>`
      )
      const result = spawnSync(
        chrome,
        [
          '--headless=new',
          `--user-data-dir=${join(work, 'chrome')}`,
          '--hide-scrollbars',
          '--allow-file-access-from-files',
          `--window-size=${width},${height}`,
          `--screenshot=${join(output, name)}`,
          pathToFileURL(page).href
        ],
        { encoding: 'utf8' }
      )
      if (result.status !== 0) throw new Error(`Chrome composed no image of ${name}:\n${result.stderr}`)
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
