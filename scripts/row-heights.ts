import { z } from 'zod'
import type { Browser } from './chrome.ts'

const rowHeightsSchema = z.object({ shown: z.number(), needed: z.number() })

type RowHeights = z.infer<typeof rowHeightsSchema>

/** How high the left sidebar's row of that Name is and how high its text needs it, in pixels. */
export const rowHeightsOf = async (browser: Browser, name: string): Promise<RowHeights> =>
  rowHeightsSchema.parse(
    await browser.page.evaluate(`(row => ({ shown: row.clientHeight, needed: row.scrollHeight }))(
      [...document.querySelectorAll('[data-slot=sidebar][data-side=left] a')].find(link => link.textContent === ${JSON.stringify(name)})
    )`)
  )
