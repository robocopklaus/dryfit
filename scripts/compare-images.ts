/** Compares two screenshot runs, their images and their Plans' labels, for `pnpm screenshot <dir> --compare <before-dir>`. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { openChrome } from './chrome.ts'
import { comparePlanLabels, labelsFileOf } from './plan-labels.ts'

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

/** The `.png` files asked for in the directory, sorted: a run also leaves its log, the pages' HTML and the Plans' labels there. */
const imagesIn = (directory: string, parts: string[] | undefined): string[] =>
  readdirSync(directory)
    .filter(file => file.endsWith('.png'))
    .filter(file => parts === undefined || parts.some(part => basename(file, '.png').includes(part)))
    .toSorted()

/**
 * The images of the runs into the two directories, only those whose name contains one of the parts where given, grouped by
 * whether and how they differ. Throws when the parts name no image, as a mistyped one would otherwise read as no change.
 */
export const compareImages = (before: string, after: string, parts?: string[]): Comparison => {
  const beforeImages = imagesIn(before, parts)
  const afterImages = imagesIn(after, parts)
  if (parts && beforeImages.length + afterImages.length === 0)
    throw new Error(`No image's name contains any of ${parts.join(',')}.`)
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
        await browser.page.evaluate(`(async () => {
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

/** Empties the directory, so an image of an earlier comparison does not stand in for one, or makes it. */
const emptyDirectory = (directory: string): void => {
  rmSync(directory, { recursive: true, force: true })
  mkdirSync(directory, { recursive: true })
}

/**
 * Writes each of the images, by its name, into `output`, which it empties first, as the image before and the image after
 * side by side, each under a caption, so a PR shows a page's change in one image: `gh` uploads at most 50 files at a time.
 */
export const composeImages = async (before: string, after: string, names: string[], output: string): Promise<void> => {
  emptyDirectory(output)
  const browser = await openChrome({ width: 100, height: 100 })
  try {
    for (const name of names) {
      const url = z.string().parse(
        await browser.page.evaluate(`(async () => {
          const images = ${JSON.stringify([before, after].map(run => dataUrl(join(run, name))))}.map(url => {
            const image = new Image()
            image.src = url
            return image
          })
          await Promise.all(images.map(image => image.decode()))
          const [captionHeight, gap] = [32, 10]
          const canvas = document.createElement('canvas')
          canvas.width = images[0].width + gap + images[1].width
          canvas.height = captionHeight + Math.max(...images.map(({ height }) => height))
          const context = canvas.getContext('2d')
          context.fillStyle = '#888'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.font = '600 16px sans-serif'
          images.forEach((image, i) => {
            const left = i * (images[0].width + gap)
            context.fillStyle = '#222'
            context.fillRect(left, 0, image.width, captionHeight)
            context.fillStyle = '#fff'
            context.fillText(['Before', 'After'][i], left + 8, 20)
            context.drawImage(image, left, captionHeight)
          })
          return canvas.toDataURL()
        })()`)
      )
      writeFileSync(join(output, name), url.replace(/^.*,/, ''), 'base64')
    }
  } finally {
    await browser.close()
  }
}

/** The width and height of a PNG, as its header gives them. */
const sizeOf = (file: string): [number, number] => {
  const header = readFileSync(file).subarray(16, 24)
  return [header.readUInt32BE(0), header.readUInt32BE(4)]
}

/**
 * Draws the images in the directory, by their names, scaled down onto `sheet-1.png` and so on in `output`, which it
 * empties first, each under its name, so a person or an agent can look through many at once. Images of one width share
 * their sheets, so each sheet holds as many as fit it whole. Resolves to the number of sheets.
 */
export const drawSheets = async (directory: string, names: string[], output: string): Promise<number> => {
  emptyDirectory(output)
  const [width, imageHeight, captionHeight, gap, rows] = [1600, 330, 36, 8, 3]
  const byWidth = new Map<number, string[]>()
  for (const name of names) {
    const [fullWidth, fullHeight] = sizeOf(join(directory, name))
    // A strip, such as a clip along a ruler, lies across the whole sheet, less high.
    const imageWidth = Math.min(width, Math.round((fullWidth * imageHeight) / fullHeight))
    byWidth.set(imageWidth, [...(byWidth.get(imageWidth) ?? []), name])
  }
  const browser = await openChrome({ width, height: rows * (captionHeight + imageHeight + gap) - gap })
  let count = 0
  try {
    for (const [imageWidth, sameWidth] of byWidth) {
      const perSheet = rows * Math.floor((width + gap) / (imageWidth + gap))
      for (let first = 0; first < sameWidth.length; first += perSheet) {
        const figures = sameWidth
          .slice(first, first + perSheet)
          .map(
            name =>
              `<figure style="margin: 0; width: ${imageWidth}px"><figcaption style="height: ${captionHeight}px; overflow-wrap: anywhere">${name}</figcaption><img src="${dataUrl(join(directory, name))}" style="display: block; width: 100%; height: ${imageHeight}px; object-fit: contain"></figure>`
          )
        const html = `<div style="position: absolute; inset: 0; display: flex; flex-wrap: wrap; align-content: start; gap: ${gap}px; background: #888; font: 11px/12px sans-serif">${figures.join('')}</div>`
        await browser.page.evaluate(`(async () => {
          document.body.innerHTML = ${JSON.stringify(html)}
          await Promise.all([...document.images].map(image => image.decode()))
        })()`)
        await browser.screenshot(join(output, `sheet-${++count}.png`))
      }
    }
  } finally {
    await browser.close()
  }
  return count
}

/**
 * Prints how the runs into the two directories differ, as `compareImages` compares them, and writes into the later one each
 * image that does into `compared/` and sheets of these and the new ones into `sheets/`.
 */
export const printComparison = async (before: string, after: string, parts?: string[]): Promise<void> => {
  const comparison = compareImages(before, after, parts)
  // The names of those that differ follow by area; the identical ones are only counted.
  console.log(
    Object.entries(comparison)
      .flatMap(([group, names]: [string, string[]]) => [
        `${names.length} ${group}`,
        ...(group === 'identical' || group === 'different' ? [] : names.map(name => `  ${name}`))
      ])
      .join('\n')
  )
  for (const [area, names] of await groupByArea(before, after, comparison.different))
    console.log(`${names.length} differ in ${area}: ${names.join(', ')}`)
  const kept = [...comparison.identical, ...comparison.different].toSorted()
  const { count, changes } = comparePlanLabels(before, after, kept)
  console.log(`${changes.length} of ${count} Plans lost or gained a label`)
  for (const { name, lost, gained } of changes)
    console.log(`  ${name}: lost ${lost.join(', ') || 'none'}, gained ${gained.join(', ') || 'none'}`)
  const [compared, sheets] = [join(after, 'compared'), join(after, 'sheets')]
  await composeImages(before, after, comparison.different, compared)
  console.log(`Each image that differs, before and after side by side: ${compared}`)
  const toRead = [...comparison.different, ...comparison.new].toSorted()
  const sheetCount = await drawSheets(after, toRead, sheets)
  console.log(`${sheetCount} sheets of the ${toRead.length} images that differ or are new: ${sheets}`)
  // One that lost all its labels has them in the run before alone.
  const plans = toRead.filter(name =>
    [before, after].some(run => existsSync(labelsFileOf(join(run, basename(name, '.png')))))
  )
  console.log(`${plans.length} of these images show a Plan: ${plans.join(', ')}`)
}
