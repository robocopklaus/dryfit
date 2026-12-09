// Compares `roomSchema` at a git ref with the working tree, or with a second ref, on the Rooms the newer one generates,
// and `surfacesOf` on every Room whose shape the newer one accepts, whatever the criteria say, grouping the Rooms they
// differ on. Each group of `roomSchema` also counts the messages both versions report, which tell why a Room rejected
// by both is rejected. Each group of `surfacesOf` holds Rooms that share a verdict in each version, and tells how far
// its corners move at most; a group of Rooms both accept shows each of them. Both load them from src/domain/index.ts,
// so a ref must be from after `surfacesOf` was added, and the newer one generates its Rooms with
// scripts/generate-rooms.ts, so a second ref must be from after `hasValidShape` was added there.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { z } from 'zod'
import type { Room, Surface } from '../src/domain/index.ts'
import type { Point3 } from '../src/lib/geometry/index.ts'

type DomainModule = typeof import('../src/domain/index.ts')
type GeneratorModule = typeof import('./generate-rooms.ts')

const ref = z.string().min(1).parse(process.argv[2])
const newRef = z.string().min(1).optional().parse(process.argv[3])

/** The Room's issues as `path: message` lines. */
const issuesOf = (schema: DomainModule['roomSchema'], room: unknown): string[] =>
  schema.safeParse(room).error?.issues.map(({ path, message }) => `${path.join('.')}: ${message}`) ?? []

/** The lines of one list missing from the other, each line counted as often as it appears. */
const without = (lines: string[], removed: string[]): string[] => {
  const rest = [...removed]
  return lines.filter(line => {
    const i = rest.indexOf(line)
    if (i === -1) return true
    rest.splice(i, 1)
    return false
  })
}

/** The messages of the lines, once each, without their paths. */
const messagesOf = (lines: string[]): string[] =>
  [...new Set(lines.map(line => line.slice(line.indexOf(': ') + 2)))].toSorted()

/** The Room's surfaces as `term: corners and holes` lines, or why computing them threw. */
const surfaceLinesOf = (surfaces: DomainModule['surfacesOf'], room: Room): string[] => {
  try {
    return surfaces(room).map(({ term, ...shape }) => `${term}: ${JSON.stringify(shape)}`)
  } catch (error) {
    return [`throws: ${String(error)}`]
  }
}

/** What the lines are about, before their `: `, once each. */
const subjectsOf = (lines: string[]): string[] =>
  [...new Set(lines.map(line => line.slice(0, line.indexOf(': '))))].toSorted()

const verdict = (issues: string[]): string => (issues.length === 0 ? 'accepted' : 'rejected')

/** The corners, the holes' included, of the surfaces the lines show of the term. */
const cornersOf = (lines: string[], term: string): Point3[] =>
  lines
    .filter(line => line.startsWith(`${term}: `))
    .flatMap(line => {
      const { corners, holes }: Omit<Surface, 'term'> = JSON.parse(line.slice(term.length + 2))
      return [...corners, ...holes.flat()]
    })

/** The largest gap between one of the points and the nearest of the others. */
const largestGap = (from: Point3[], to: Point3[]): number =>
  Math.max(...from.map(p => Math.min(...to.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))))

/**
 * How far a Room's surfaces move from one version to the other: the largest distance from a corner of either version
 * to the nearest corner the other shows of the same term, unchanged surfaces included, so a surface may gain or lose
 * corners, or appear or vanish beside others of its term. Infinite when one version shows a term the other does not,
 * or when computing the surfaces threw.
 */
const largestMove = (oldLines: string[], newLines: string[]): number => {
  const lines = [...oldLines, ...newLines]
  if (lines.some(line => line.startsWith('throws: '))) return Infinity
  return Math.max(
    ...subjectsOf(lines).map(term => {
      const [before, after] = [cornersOf(oldLines, term), cornersOf(newLines, term)]
      return Math.max(largestGap(before, after), largestGap(after, before))
    })
  )
}

/** A Room and the lines one version has and the other lacks. */
interface Difference {
  removed: string[]
  added: string[]
  room: unknown
}

/**
 * Rooms that differ the same way, how many report each message in both versions, and how far their surfaces move at
 * most.
 */
interface Group {
  change: string
  differences: Difference[]
  kept: Map<string, number>
  move: number
}

const directory = mkdtempSync(join(tmpdir(), 'diff-run-'))
try {
  /** A copy of the sources at the git ref, which reads the working tree's packages. */
  const copyAt = (at: string): string => {
    const copy = mkdtempSync(join(directory, 'ref-'))
    const archive = execFileSync('git', ['archive', at, 'package.json', 'src', 'scripts'])
    execFileSync('tar', ['-x', '-C', copy], { input: archive })
    symlinkSync(resolve('node_modules'), join(copy, 'node_modules'))
    return copy
  }
  const newRoot = newRef ? copyAt(newRef) : fileURLToPath(new URL('..', import.meta.url))
  const old: DomainModule = await import(pathToFileURL(join(copyAt(ref), 'src/domain/index.ts')).href)
  const current: DomainModule = await import(pathToFileURL(join(newRoot, 'src/domain/index.ts')).href)
  const { generateRooms, hasValidShape }: GeneratorModule = await import(
    pathToFileURL(join(newRoot, 'scripts/generate-rooms.ts')).href
  )
  const rooms = generateRooms(5000, 1)

  const [schemaGroups, surfaceGroups] = [new Map<string, Group>(), new Map<string, Group>()]
  /**
   * Adds the difference, the messages its Room keeps and how far its surfaces move to the group of Rooms that differ
   * alike, which the key names.
   */
  const addTo = (
    groups: Map<string, Group>,
    key: string,
    change: string,
    difference: Difference,
    kept: string[],
    move = 0
  ): void => {
    const group: Group = groups.get(key) ?? { change, differences: [], kept: new Map(), move }
    group.differences.push(difference)
    for (const message of kept) group.kept.set(message, (group.kept.get(message) ?? 0) + 1)
    group.move = Math.max(group.move, move)
    groups.set(key, group)
  }
  let [oldAccepted, newAccepted] = [0, 0]
  for (const room of rooms) {
    const [oldIssues, newIssues] = [issuesOf(old.roomSchema, room), issuesOf(current.roomSchema, room)]
    const verdicts = `${verdict(oldIssues)} → ${verdict(newIssues)}`
    if (oldIssues.length === 0) oldAccepted++
    if (newIssues.length === 0) newAccepted++
    if (hasValidShape(room)) {
      const [oldLines, newLines] = [surfaceLinesOf(old.surfacesOf, room), surfaceLinesOf(current.surfacesOf, room)]
      const [removed, added] = [without(oldLines, newLines), without(newLines, oldLines)]
      const subjects = subjectsOf([...removed, ...added]).join(', ')
      const change = `${verdicts}: ${subjects}`
      if (subjects) addTo(surfaceGroups, change, change, { removed, added, room }, [], largestMove(oldLines, newLines))
    }
    const [removed, added] = [without(oldIssues, newIssues), without(newIssues, oldIssues)]
    if (removed.length === 0 && added.length === 0) continue
    addTo(
      schemaGroups,
      JSON.stringify([verdicts, messagesOf(removed), messagesOf(added)]),
      verdicts,
      { removed, added, room },
      messagesOf(without(newIssues, added))
    )
  }

  console.log(`${ref}: ${oldAccepted} of ${rooms.length} Rooms accepted`)
  console.log(`${newRef ?? 'working tree'}: ${newAccepted} of ${rooms.length} Rooms accepted`)
  for (const [name, groups] of Object.entries({ roomSchema: schemaGroups, surfacesOf: surfaceGroups })) {
    const count = [...groups.values()].reduce((sum, group) => sum + group.differences.length, 0)
    const isSurfaces = name === 'surfacesOf'
    const shown = isSurfaces ? ', or by every Room where both versions accept them' : ''
    console.log(`\n${name}: ${count} differences in ${groups.size} groups, each shown by its first Room${shown}:`)
    for (const { change, differences, kept, move } of [...groups.values()].toSorted(
      (a, b) => b.differences.length - a.differences.length
    )) {
      console.log(`\n${change}: ${differences.length}`)
      if (isSurfaces) console.log(`  largest corner move: ${move.toFixed(2)} mm`)
      if (kept.size > 0) {
        const tallies = [...kept]
          .toSorted(([, a], [, b]) => b - a)
          .map(([message, roomCount]) => `${message} ×${roomCount}`)
        console.log(`  kept: ${tallies.join(', ')}`)
      }
      const isEachShown = isSurfaces && change.startsWith('accepted → accepted')
      for (const { removed, added, room } of isEachShown ? differences : differences.slice(0, 1)) {
        for (const line of removed) console.log(`  - ${line}`)
        for (const line of added) console.log(`  + ${line}`)
        console.log(`  ${JSON.stringify(room)}`)
      }
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true })
}
