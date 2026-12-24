/**
 * `pnpm evidence [ref]`: runs every brute-force reference in `scripts/` as docs/agents/evidence-runs.md asks, several at
 * once, in about 2 minutes, and prints the table a PR shows, the seeds of each reference added up, and below it every
 * case a reference and the domain layer disagree on and every run that failed. With a git ref it checks the `src/` at
 * that ref with the working tree's references, to show that they find the fault a change fixes; the references of Pieces
 * fail on a ref from before #308, whose boxes carry no conflicts, and that of Distances on one from before #362.
 */
import { execFile } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { z } from 'zod'
import { copySources } from './copy-sources.ts'
import { lastLineSchema, type Tally } from './reference-tally.ts'

/** A reference, how many cases it takes and the seeds to run it with. */
interface Reference {
  script: string
  count: number
  seeds: number[]
}

/** The slowest first, so none is left running alone at the end. */
const references: Reference[] = [
  { script: 'reference-above-floor.ts', count: 1500, seeds: [3] },
  { script: 'reference-piece-below-ceiling.ts', count: 2000, seeds: [3, 4, 5] },
  { script: 'reference-piece-overlap.ts', count: 1800, seeds: [3, 4, 5, 6] },
  { script: 'reference-distance.ts', count: 2500, seeds: [3, 4, 5, 6] },
  { script: 'reference-below-ceiling.ts', count: 5000, seeds: [1, 2, 3, 4] },
  { script: 'reference-ceiling-gaps.ts', count: 1000, seeds: [1, 2] }
]

const added = (a: Tally, b: Tally): Tally => ({
  checked: a.checked + b.checked,
  reported: a.reported + b.reported,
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

  const runs = references.flatMap(({ script, count, seeds }) =>
    seeds.map(seed => ({ script, count, seed, name: `\`${script} ${count}\`, seeds ${seeds.join(', ')}` }))
  )
  const rows = new Map<string, Tally>()
  const printed: string[] = []
  const waiting = [...runs]
  let done = 0
  const work = async (): Promise<void> => {
    for (let run = waiting.shift(); run; run = waiting.shift()) {
      const { script, count, seed, name } = run
      const label = `${script} ${count} ${seed}`
      const args = [join(root, 'scripts', script), String(count), String(seed)]
      try {
        const { stdout } = await promisify(execFile)(process.execPath, args, { maxBuffer: Infinity })
        const lines = stdout.trimEnd().split('\n')
        const { tallies } = lastLineSchema.parse(JSON.parse(lines.pop() ?? ''))
        for (const [checks, tally] of Object.entries(tallies)) {
          const row = `${name}: ${checks}`
          const sum = rows.get(row)
          rows.set(row, sum ? added(sum, tally) : tally)
        }
        printed.push(...lines.map(line => `${label}: ${line}`))
      } catch (error) {
        printed.push(`${label} failed: ${String(error)}`)
        process.exitCode = 1
      }
      done++
      console.error(`${done} of ${runs.length} done: ${label}`)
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
  if (printed.length > 0) console.log(`\n${printed.join('\n')}`)
} finally {
  rmSync(directory, { recursive: true, force: true })
}
