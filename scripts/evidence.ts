/**
 * `pnpm evidence [ref]`: runs every brute-force reference in `scripts/` as docs/agents/evidence-runs.md asks, several at
 * once, in about 2 minutes, and prints the table a PR shows, the seeds of each reference added up, and below it every
 * case a reference and the domain layer disagree on. With a git ref it checks the `src/` at that ref with the working
 * tree's references, to show that they find the fault a change fixes. The references still run by hand, one at a time.
 */
import { execFile } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { z } from 'zod'
import { copySources } from './copy-sources.ts'

/** A reference with how many Rooms or cases each seed gives it, none where it takes neither. */
interface Reference {
  script: string
  count?: number
  seeds?: number[]
}

/** The slowest first, so none is left running alone at the end. */
const references: Reference[] = [
  { script: 'reference-above-floor.ts' },
  { script: 'reference-piece-below-ceiling.ts', count: 2000, seeds: [3, 4, 5] },
  { script: 'reference-piece-overlap.ts', count: 1800, seeds: [3, 4, 5, 6] },
  { script: 'reference-below-ceiling.ts', count: 5000, seeds: [1, 2, 3, 4] },
  { script: 'reference-ceiling-gaps.ts', count: 1000, seeds: [1, 2] }
]

/** The last line each reference prints: how often it agrees with the domain layer, by what it checks. */
const lastLineSchema = z.object({
  tallies: z.record(
    z.string(),
    z.object({ checked: z.int(), agree: z.int(), withinBoundary: z.int(), disagree: z.int() })
  )
})
type Tally = z.infer<typeof lastLineSchema>['tallies'][string]

const added = (a: Tally, b: Tally): Tally => ({
  checked: a.checked + b.checked,
  agree: a.agree + b.agree,
  withinBoundary: a.withinBoundary + b.withinBoundary,
  disagree: a.disagree + b.disagree
})

const ref = z.string().min(1).optional().parse(process.argv[2])
const directory = mkdtempSync(join(tmpdir(), 'evidence-'))
try {
  const workingTree = fileURLToPath(new URL('..', import.meta.url))
  const root = ref ? copySources(directory, ref, 'src') : workingTree
  if (ref) cpSync(join(workingTree, 'scripts'), join(root, 'scripts'), { recursive: true })

  const runs = references.flatMap(({ script, count, seeds }) => {
    const name = [script, ...(count ? [count] : []), ...(seeds ? [`seeds ${seeds.join(', ')}`] : [])].join(' ')
    return (seeds ?? [undefined]).map(seed => ({ name, args: [script, count, seed].filter(arg => arg !== undefined) }))
  })
  const rows = new Map<string, Tally>()
  const disagreements: string[] = []
  const waiting = [...runs]
  let done = 0
  const work = async (): Promise<void> => {
    for (let run = waiting.shift(); run; run = waiting.shift()) {
      const [script = '', ...args] = run.args.map(String)
      const { stdout } = await promisify(execFile)(process.execPath, [join(root, 'scripts', script), ...args], {
        maxBuffer: Infinity
      })
      const lines = stdout.trimEnd().split('\n')
      const { tallies } = lastLineSchema.parse(JSON.parse(lines.pop() ?? ''))
      for (const [checks, tally] of Object.entries(tallies)) {
        const row = `\`${run.name}\`: ${checks}`
        const sum = rows.get(row)
        rows.set(row, sum ? added(sum, tally) : tally)
      }
      disagreements.push(...lines.map(line => `${run.args.join(' ')}: ${line}`))
      done++
      console.error(`${done} of ${runs.length} done: ${run.args.join(' ')}`)
    }
  }
  // Two cores stay free, so the machine stays usable meanwhile.
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, work))

  console.log(`| ${ref ?? 'working tree'} | checked | agree | within 1 mm of the boundary | disagree |`)
  console.log('|---|---|---|---|---|')
  for (const [row, { checked, agree, withinBoundary, disagree }] of [...rows].toSorted(([a], [b]) =>
    a.localeCompare(b)
  ))
    console.log(`| ${row} | ${checked} | ${agree} | ${withinBoundary} | ${disagree} |`)
  if (disagreements.length > 0) console.log(`\n${disagreements.join('\n')}`)
} finally {
  rmSync(directory, { recursive: true, force: true })
}
