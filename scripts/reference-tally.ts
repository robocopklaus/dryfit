/** How the brute-force references compare their verdicts with the domain layer's, count them and print the counts. */
import { z } from 'zod'

const tallySchema = z.object({
  checked: z.int(),
  /** How many the domain layer reports or rejects; none where a reference compares lengths. */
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
 * Counts whether the domain layer's answer matches the reference's, one that matches it with either 4 or 6 mm alone as
 * within 1 mm of the boundary, and prints every other case they disagree on with its details.
 */
export const compareAnswers = (
  tally: Tally,
  isMatching: (tolerance: number) => boolean,
  detailsOf: () => object
): void => {
  tally.checked++
  if (isMatching(5)) tally.agree++
  else if (isMatching(4) !== isMatching(6)) tally.withinBoundary++
  else {
    tally.disagree++
    console.log(JSON.stringify(detailsOf()))
  }
}

/** Compares the domain layer's verdict with the reference's as `compareAnswers` does, and counts what it reports. */
export const compareVerdicts = (
  tally: Tally,
  isReportedByDomain: boolean,
  isReportedByReference: (tolerance: number) => boolean,
  detailsOf: () => object
): void => {
  if (isReportedByDomain) tally.reported++
  compareAnswers(
    tally,
    tolerance => isReportedByReference(tolerance) === isReportedByDomain,
    () => ({ isReportedByDomain, ...detailsOf() })
  )
}

export const printTallies = (tallies: Record<string, Tally>): void => console.log(JSON.stringify({ tallies }))
