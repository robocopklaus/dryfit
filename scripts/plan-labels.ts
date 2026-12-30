/**
 * The labels a Plan shows, such as a length or a Product's Name, most of which hide where they do not fit: `pnpm
 * screenshot` saves them beside each image of a Plan, and `--compare` tells which are lost and gained between two runs.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import type { Browser } from './chrome.ts'
import { without } from './without.ts'

const labelsSchema = z.array(z.string())

/** The file that holds the labels of the image at the path, given without its `.png`. */
export const labelsFileOf = (image: string): string => `${image}.labels.json`

/**
 * The labels the page's Plan shows, sorted, those of the line below it included; none on a page without one. The
 * whole Plan lies three elements above its drawing (`-plan-view.tsx`). A label too long for its segment wraps onto a line
 * its box cuts off (`-plan-label.tsx`), so that box, the element around it hidden from assistive technology, holds more
 * than it shows. The hint below the Plan hides once a Piece is picked, but keeps its place. One that another label covers
 * counts as shown.
 */
export const planLabelsOf = async (browser: Browser): Promise<string[]> =>
  labelsSchema.parse(
    await browser.page.evaluate(`(() => {
      const plan = document.querySelector('main svg[role=img]')?.parentElement.parentElement.parentElement
      return [...(plan?.querySelectorAll('span, a') ?? [])]
        .filter(({ childElementCount, textContent }) => childElementCount === 0 && textContent !== '')
        .filter(label => getComputedStyle(label).visibility === 'visible')
        .filter(label => {
          const box = label.closest('[aria-hidden]') ?? label
          return getComputedStyle(box).overflowY !== 'hidden' || box.scrollHeight <= box.clientHeight
        })
        .map(({ textContent }) => textContent)
        .sort()
    })()`)
  )

/** Saves the labels the page's Plan shows beside the image at the path, given without its `.png`; none, no file. */
export const savePlanLabels = async (browser: Browser, image: string): Promise<void> => {
  const labels = await planLabelsOf(browser)
  if (labels.length > 0) writeFileSync(labelsFileOf(image), JSON.stringify(labels))
}

/** The labels saved of the image, named without its `.png`, in the run into the directory. */
const labelsIn = (run: string, name: string): string[] => {
  const file = labelsFileOf(join(run, name))
  return existsSync(file) ? labelsSchema.parse(JSON.parse(readFileSync(file, 'utf8'))) : []
}

/** What one Plan's image, named without its `.png`, shows no more and shows anew. */
export interface LabelChange {
  name: string
  lost: string[]
  gained: string[]
}

export interface LabelComparison {
  /** How many of the images have labels in either run. */
  count: number
  changes: LabelChange[]
}

/**
 * Compares the labels of the images, by their names, between the runs into the two directories. An image with labels in
 * one run only counts as without any in the other, so a Plan that lost them all is told, too.
 */
export const comparePlanLabels = (before: string, after: string, images: string[]): LabelComparison => {
  const plans = images
    .map(image => basename(image, '.png'))
    .map(name => ({ name, old: labelsIn(before, name), current: labelsIn(after, name) }))
    .filter(({ old, current }) => old.length + current.length > 0)
  const changes = plans.map(({ name, old, current }): LabelChange => ({
    name,
    lost: without(old, current),
    gained: without(current, old)
  }))
  return { count: plans.length, changes: changes.filter(({ lost, gained }) => lost.length + gained.length > 0) }
}
