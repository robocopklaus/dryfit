// Compares `roomSchema` at a git ref with the working tree on generated Rooms, and `surfacesOf` on every Room whose
// shape the working tree accepts, whatever the criteria say, grouping the Rooms they differ on. Each group of
// `roomSchema` also counts the messages both versions report, which tell why a Room rejected by both is rejected. Both load them from
// src/domain/index.ts, so the ref must be from after `surfacesOf` was added.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { type Room, roomSchema, surfacesOf } from '../src/domain/index.ts'
import { generateRooms, hasValidShape } from './generate-rooms.ts'

type DomainModule = typeof import('../src/domain/index.ts')

const ref = z.string().min(1).parse(process.argv[2])
const rooms = generateRooms(5000, 1)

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
const subjectsOf = (lines: string[]): string =>
  [...new Set(lines.map(line => line.slice(0, line.indexOf(': '))))].toSorted().join(', ')

const verdict = (issues: string[]): string => (issues.length === 0 ? 'accepted' : 'rejected')

/** Rooms whose issues differ the same way, shown by the first of them, and how many report each message in both versions. */
interface Group {
  count: number
  change: string
  removed: string[]
  added: string[]
  room: unknown
  kept: Map<string, number>
}

const directory = mkdtempSync(join(tmpdir(), 'diff-run-'))
try {
  execFileSync('tar', ['-x', '-C', directory], { input: execFileSync('git', ['archive', ref, 'package.json', 'src']) })
  symlinkSync(resolve('node_modules'), join(directory, 'node_modules'))
  const old: DomainModule = await import(pathToFileURL(join(directory, 'src/domain/index.ts')).href)

  const [schemaGroups, surfaceGroups] = [new Map<string, Group>(), new Map<string, Group>()]
  /** Counts the Room, and the messages it keeps, in the group of Rooms that differ the same way, which the key names. */
  const countIn = (
    groups: Map<string, Group>,
    key: string,
    first: Omit<Group, 'count' | 'kept'>,
    kept: string[]
  ): void => {
    const group = groups.get(key) ?? { ...first, count: 0, kept: new Map() }
    group.count++
    for (const message of kept) group.kept.set(message, (group.kept.get(message) ?? 0) + 1)
    groups.set(key, group)
  }
  let [oldAccepted, newAccepted] = [0, 0]
  for (const room of rooms) {
    if (hasValidShape(room)) {
      const [oldLines, newLines] = [surfaceLinesOf(old.surfacesOf, room), surfaceLinesOf(surfacesOf, room)]
      const [removed, added] = [without(oldLines, newLines), without(newLines, oldLines)]
      const change = subjectsOf([...removed, ...added])
      if (change) countIn(surfaceGroups, change, { change, removed, added, room }, [])
    }
    const [oldIssues, newIssues] = [issuesOf(old.roomSchema, room), issuesOf(roomSchema, room)]
    if (oldIssues.length === 0) oldAccepted++
    if (newIssues.length === 0) newAccepted++
    const [removed, added] = [without(oldIssues, newIssues), without(newIssues, oldIssues)]
    if (removed.length === 0 && added.length === 0) continue
    const change = `${verdict(oldIssues)} → ${verdict(newIssues)}`
    countIn(
      schemaGroups,
      JSON.stringify([change, messagesOf(removed), messagesOf(added)]),
      { change, removed, added, room },
      messagesOf(without(newIssues, added))
    )
  }

  console.log(`${ref}: ${oldAccepted} of ${rooms.length} Rooms accepted`)
  console.log(`working tree: ${newAccepted} of ${rooms.length} Rooms accepted`)
  for (const [name, groups] of Object.entries({ roomSchema: schemaGroups, surfacesOf: surfaceGroups })) {
    const differences = [...groups.values()].reduce((sum, group) => sum + group.count, 0)
    console.log(`\n${name}: ${differences} differences in ${groups.size} groups, each shown by its first Room:`)
    for (const { count, change, removed, added, room, kept } of [...groups.values()].toSorted(
      (a, b) => b.count - a.count
    )) {
      console.log(`\n${change}: ${count}`)
      for (const line of removed) console.log(`  - ${line}`)
      for (const line of added) console.log(`  + ${line}`)
      if (kept.size > 0) {
        const tallies = [...kept]
          .toSorted(([, a], [, b]) => b - a)
          .map(([message, roomCount]) => `${message} ×${roomCount}`)
        console.log(`  kept: ${tallies.join(', ')}`)
      }
      console.log(`  ${JSON.stringify(room)}`)
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true })
}
