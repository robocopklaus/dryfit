/**
 * Saves how a page moves, for a pull request to show, such as the ruler that unfolds while a 3D view loads:
 *
 *   const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
 *   await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study`)
 *   await saveFrames(browser, 'ruler-wide', [420, 700, 900, 1500])
 *   await browser.close()
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Browser } from './chrome.ts'
import { drawSheets } from './compare-images.ts'

/**
 * Stops the page's animations at each time, in milliseconds after each began, its delay included, and saves the page into
 * the directory, as `420ms.png`, and all of them together onto sheets in its `sheets/`, which it empties first. An animation
 * that ended before the call, and does not hold its end, stays ended.
 */
export const saveFrames = async (browser: Browser, directory: string, times: number[]): Promise<void> => {
  mkdirSync(directory, { recursive: true })
  // Kept from the start, as the page no longer lists one once a time lies past its end.
  await browser.page.evaluate('void (window.stopped = document.getAnimations())')
  const names: string[] = []
  for (const time of times) {
    await browser.page.evaluate(`window.stopped.forEach(animation => {
      animation.pause()
      animation.currentTime = ${time}
    })`)
    const name = `${time}ms.png`
    await browser.screenshot(join(directory, name))
    names.push(name)
  }
  await drawSheets(directory, names, join(directory, 'sheets'))
}
