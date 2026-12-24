/** How the brute-force references compare their verdicts with the domain layer's, count them and print the counts. */
import { z } from 'zod'

const tallySchema = z.object({
  checked: z.int(),
  /** How many the domain layer reports or rejects. */
  reported: z.int(),
  agree: z.int(),
  withinBoundary: z.int(),
  disagree: z.int()
})
export type Tally = z.infer<typeof tallySchema>

/** The last line each reference prints: its tallies by what they count, which `pnpm evidence` adds up. */
export const lastLineSchema = z.object({ tallies: z.record(z.string(), tallySchema) })

export const newTally = (): Tally => ({ checked: 0, reported: 0, agree: 0, withinBoundary: 0, disagree: 0 })

/**
 * Counts how the domain layer's verdict and the reference's compare, the reference's flipping between 4 and 6 mm as within
 * 1 mm of the boundary, and prints every other case they disagree on with its details.
 */
export const compareVerdicts = (
  tally: Tally,
  isReportedByDomain: boolean,
  isReportedByReference: (tolerance: number) => boolean,
  detailsOf: () => object
): void => {
  tally.checked++
  if (isReportedByDomain) tally.reported++
  if (isReportedByDomain === isReportedByReference(5)) tally.agree++
  else if (isReportedByReference(4) !== isReportedByReference(6)) tally.withinBoundary++
  else {
    tally.disagree++
    console.log(JSON.stringify({ isReportedByDomain, ...detailsOf() }))
  }
}

export const printTallies = (tallies: Record<string, Tally>): void => console.log(JSON.stringify({ tallies }))
