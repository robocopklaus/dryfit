/** Compares two screenshot runs, their images and their Plans' labels, for `pnpm screenshot <dir> --compare <before-dir>`. */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { chromePath, openChrome } from './chrome.ts'
import { comparePlanLabels } from './plan-labels.ts'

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

/** The `.png` files in the directory, sorted: a run also leaves its log, the pages' HTML, the Plans' labels and `compared/` there. */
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

/** The image as a URL a page may read the pixels of, as it may not those of a file. */
const dataUrl = (file: string): string => `data:image/png;base64,${readFileSync(file).toString('base64')}`

/**
 * The names of the images by the smallest rectangle that holds every pixel in which each differs from before, such as
 * `76 × 16 px at 17, 768`, so the pages a change alters in the same place stand together. An image whose bytes alone differ
 * stands under `no pixel`, one that is larger or smaller than before under `another size`.
 */
export const groupByArea = async (before: string, after: string, names: string[]): Promise<Map<string, string[]>> => {
  const groups = new Map<string, string[]>()
  const browser = await openChrome({ width: 100, height: 100 })
  try {
    for (const name of names) {
      const area = z.string().parse(
        await browser.evaluate(`(async () => {
          const [before, after] = await Promise.all(${JSON.stringify([before, after].map(run => dataUrl(join(run, name))))}.map(async url => {
            const image = new Image()
            image.src = url
            await image.decode()
            const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
            context.drawImage(image, 0, 0)
            return context.getImageData(0, 0, image.width, image.height)
          }))
          if (before.width !== after.width || before.height !== after.height) return 'another size'
          const pixels = new Uint32Array(before.data.buffer)
          let [left, top, right, bottom] = [Infinity, Infinity, -1, -1]
          new Uint32Array(after.data.buffer).forEach((pixel, i) => {
            if (pixel === pixels[i]) return
            const x = i % after.width
            const y = Math.floor(i / after.width)
            left = Math.min(left, x)
            top = Math.min(top, y)
            right = Math.max(right, x)
            bottom = Math.max(bottom, y)
          })
          return right < 0 ? 'no pixel' : \`\${right - left + 1} × \${bottom - top + 1} px at \${left}, \${top}\`
        })()`)
      )
      groups.set(area, [...(groups.get(area) ?? []), name])
    }
  } finally {
    await browser.close()
  }
  return groups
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
        chromePath,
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

/** Prints how the runs into the two directories differ, and writes each image that does into `compared/` in the later one. */
export const printComparison = async (before: string, after: string): Promise<void> => {
  const comparison = compareImages(before, after)
  console.log(
    Object.entries(comparison)
      .flatMap(([group, names]: [string, string[]]) => [`${names.length} ${group}`, ...names.map(name => `  ${name}`)])
      .join('\n')
  )
  for (const [area, names] of await groupByArea(before, after, comparison.different))
    console.log(`${names.length} differ in ${area}: ${names.join(', ')}`)
  const kept = [...comparison.identical, ...comparison.different].toSorted()
  const { count, changes } = comparePlanLabels(before, after, kept)
  console.log(`${changes.length} of ${count} Plans lost or gained a label`)
  for (const { name, lost, gained } of changes)
    console.log(`  ${name}: lost ${lost.join(', ') || 'none'}, gained ${gained.join(', ') || 'none'}`)
  const compared = join(after, 'compared')
  composeImages(before, after, comparison.different, compared)
  console.log(`Each image that differs, before and after side by side: ${compared}`)
}
