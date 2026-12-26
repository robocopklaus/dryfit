/** The part of a page `pnpm screenshot --clip` saves magnified beside each image, to judge what lies a pixel apart. */
import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import type { Browser } from './chrome.ts'

/** How many times as large as on the page its image shows it: Chrome draws it at that size, so it stays sharp. */
const scale = 4

/** `<x>,<y>,<width>,<height>`, in the pixels of the page's window, as an image of the whole page counts them. */
export const clipSchema = z
  .string()
  .transform(text => text.split(',').map(Number))
  .pipe(z.tuple([z.int().min(0), z.int().min(0), z.int().positive(), z.int().positive()]))
  .transform(([x, y, width, height]) => ({ x, y, width, height }))
export type Clip = z.infer<typeof clipSchema>

/** Saves an image of the part of the browser's page as a PNG. */
export const saveClip = async (browser: Browser, clip: Clip, file: string): Promise<void> => {
  const { data } = z
    .object({ data: z.base64() })
    .parse(await browser.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale } }))
  writeFileSync(file, Buffer.from(data, 'base64'))
}
