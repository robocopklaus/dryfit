/**
 * `node scripts/compare-overlap-orders.ts [ref]`, about 40 s: the trial behind #352. Three Ceiling faces, and three
 * Rooms of a Storey with the same Footprints, of which two meet along a line and a third overlaps both by a tooth or a
 * corner: how often the verdict depends on their order, at the ref (`origin/main`) and in the working tree, and every way
 * the two verdicts differ. The two that meet may overlap or lie apart by up to 3 mm, and one Ceiling face in four runs
 * clockwise, which no Footprint may.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type * as Domain from '../src/domain/index.ts'
import { copySources } from './copy-sources.ts'
import { randomFrom } from './generate-rooms.ts'
import { kitchen, wall } from './sample-data.ts'

type Footprint = Domain.Room['footprint']

const count = 2500
const random = randomFrom(11)
const int = (from: number, to: number): number => Math.round(from + random() * (to - from))
const orders = [
  [0, 1, 2],
  [2, 0, 1],
  [0, 2, 1]
]

const partsOf = (): Footprint[] => {
  const [x, slant, width, depth] = [2500, int(-800, 800), int(3, 12), int(6, 30)]
  const [left, right] = [x - width + int(-3, 3), x + width + int(-3, 3)]
  const [tip, gap] = [x + int(-8, 8), random() < 0.5 ? 0 : int(-3, 3)]
  const top: Footprint =
    random() < 0.5
      ? [
          [right, 0],
          [right, depth],
          [left, depth],
          [left, 0]
        ]
      : [
          [right, 0],
          [tip, depth],
          [left, 0]
        ]
  return [
    [
      [0, 0],
      [x, 0],
      [x + slant, 2000],
      [0, 2000]
    ],
    [
      [x + gap, 0],
      [5000, 0],
      [5000, 2000],
      [x + slant + gap, 2000]
    ],
    [[0, -2000], [5000, -2000], [5000, 0], ...top, [0, 0]]
  ]
}

const faceOver = (footprint: Footprint): Domain.Room['ceiling'][number] => footprint.map(([x, y]) => [x, y, 2450])
const bare = { ...kitchen, openings: [], fixtures: [] }
const roomOf = (parts: Footprint[]): object => {
  const footprint: Footprint = [
    [0, -2000],
    [5000, -2000],
    [5000, 2000],
    [0, 2000]
  ]
  return { ...bare, footprint, ceiling: parts.map(faceOver) }
}
const homeOf = (parts: Footprint[]): object => ({
  name: 'Villa',
  storeys: [
    {
      name: 'Ground floor',
      elevation: 0,
      rooms: parts.map((footprint, i) => ({
        ...bare,
        name: `Room ${i + 1}`,
        footprint,
        edges: footprint.map(() => wall),
        ceiling: [faceOver(footprint)]
      }))
    }
  ]
})

const directory = mkdtempSync(join(tmpdir(), 'overlap-orders-'))
try {
  const root = copySources(directory, process.argv[2] ?? 'origin/main', 'src')
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const before = (await import(join(root, 'src/domain/index.ts'))) as typeof Domain
  const after: typeof Domain = await import('../src/domain/index.ts')
  const tallies = new Map<string, number>()
  const add = (key: string): void => void tallies.set(key, (tallies.get(key) ?? 0) + 1)
  const parsers = {
    'Ceiling faces': (domain: typeof Domain, list: Footprint[]) => domain.roomSchema.safeParse(roomOf(list)),
    Rooms: (domain: typeof Domain, list: Footprint[]) => domain.wholeHomeSchema.safeParse(homeOf(list))
  }
  for (let i = 0; i < count; i++) {
    const parts = partsOf()
    const turned = int(0, 11)
    for (const [name, parse] of Object.entries(parsers)) {
      const hasTurnedFace = name === 'Ceiling faces' && turned < 3
      const listed = parts.map((part, index) => (hasTurnedFace && index === turned ? part.toReversed() : part))
      const label = `${name}${hasTurnedFace ? ', one clockwise' : ''}`
      const issuesIn = (domain: typeof Domain): string[][] =>
        orders.map(order =>
          (
            parse(
              domain,
              order.map(index => listed[index] ?? [])
            ).error?.issues ?? []
          ).map(({ path, message }) => `${path.join('.')} ${message}`)
        )
      const [old, now] = [issuesIn(before), issuesIn(after)]
      add(`${label}: cases`)
      if (new Set(old.map(issues => issues.length > 0)).size > 1) add(`${label}: order decides at the ref`)
      if (new Set(now.map(issues => issues.length > 0)).size > 1) add(`${label}: order decides now`)
      for (const [j, order] of orders.entries()) {
        const [was, is] = [old[j] ?? [], now[j] ?? []]
        if (was.some(issue => !is.includes(issue))) add(`${label}: an issue only at the ref, order ${order.join('')}`)
        if (is.some(issue => !was.includes(issue))) add(`${label}: an issue only now, order ${order.join('')}`)
      }
    }
  }
  console.log({ cases: count, ...Object.fromEntries([...tallies].toSorted(([a], [b]) => a.localeCompare(b))) })
} finally {
  rmSync(directory, { recursive: true, force: true })
}
