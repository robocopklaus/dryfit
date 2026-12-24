/**
 * The labels a Plan shows, such as a length or a Product's Name, which hide where they do not fit: `pnpm screenshot`
 * saves them beside each image of a Plan, and `--compare` tells which are lost and gained between two runs.
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { Browser } from './chrome.ts'
import { without } from './without.ts'

const labelsSchema = z.array(z.string())
const suffix = '.labels.json'

/**
 * The labels the page's Plan shows, sorted, those of the line below it included; none on a page without one. A label too
 * long for its segment wraps onto a line its box cuts off (`-plan-label.tsx`), so that box holds more than it shows.
 */
export const planLabelsOf = async (browser: Browser): Promise<string[]> =>
  labelsSchema.parse(
    await browser.evaluate(`(() => {
      const plan = document.querySelector('main svg[role=img]')?.parentElement.parentElement.parentElement
      return [...(plan?.querySelectorAll('span, a') ?? [])]
        .filter(({ childElementCount, textContent }) => childElementCount === 0 && textContent !== '')
        .filter(label => getComputedStyle(label).overflowY !== 'hidden' || label.scrollHeight <= label.clientHeight)
        .map(({ textContent }) => textContent)
        .sort()
    })()`)
  )

/** Saves the labels the page's Plan shows beside the image at the path, given without its `.png`; none, no file. */
export const savePlanLabels = async (browser: Browser, image: string): Promise<void> => {
  const labels = await planLabelsOf(browser)
  // Labels from an earlier run must not stand in for this run's.
  rmSync(image + suffix, { force: true })
  if (labels.length > 0) writeFileSync(image + suffix, JSON.stringify(labels))
}

/** What one Plan's image, named without its `.png`, shows no more and shows anew. */
export interface LabelChange {
  name: string
  lost: string[]
  gained: string[]
}

export interface LabelComparison {
  /** How many images of a Plan both runs hold. */
  count: number
  changes: LabelChange[]
}

/** Compares the labels of each Plan that both runs into the two directories show. */
export const comparePlanLabels = (before: string, after: string): LabelComparison => {
  const [inBefore, inAfter] = [before, after].map(run => readdirSync(run).filter(file => file.endsWith(suffix)))
  const files = (inAfter ?? []).filter(file => inBefore?.includes(file)).toSorted()
  const changes = files.map((file): LabelChange => {
    const [old = [], current = []] = [before, after].map(run =>
      labelsSchema.parse(JSON.parse(readFileSync(join(run, file), 'utf8')))
    )
    return { name: file.slice(0, -suffix.length), lost: without(old, current), gained: without(current, old) }
  })
  return { count: files.length, changes: changes.filter(({ lost, gained }) => lost.length + gained.length > 0) }
}
