// Compares `roomSchema` at a git ref with the working tree on generated Rooms, grouping the Rooms they differ on, and
// `surfacesOf` on the Rooms either accepts. Both load them from src/domain/index.ts, so the ref must be from after `surfacesOf` was added.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { roomSchema, surfacesOf } from '../src/domain/index.ts'
import { generateRooms } from './generate-rooms.ts'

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

const verdict = (issues: string[]): string => (issues.length === 0 ? 'accepted' : 'rejected')

/** Rooms whose issues differ the same way, shown by the first of them. */
interface Group {
  count: number
  change: string
  removed: string[]
  added: string[]
  room: unknown
}

const directory = mkdtempSync(join(tmpdir(), 'diff-run-'))
try {
  execFileSync('tar', ['-x', '-C', directory], { input: execFileSync('git', ['archive', ref, 'package.json', 'src']) })
  symlinkSync(resolve('node_modules'), join(directory, 'node_modules'))
  const old: DomainModule = await import(pathToFileURL(join(directory, 'src/domain/index.ts')).href)

  const roomsWithOtherSurfaces = rooms
    .flatMap(room => roomSchema.safeParse(room).data ?? old.roomSchema.safeParse(room).data ?? [])
    .filter(room => JSON.stringify(old.surfacesOf(room)) !== JSON.stringify(surfacesOf(room)))
  const groups = new Map<string, Group>()
  let [oldAccepted, newAccepted] = [0, 0]
  for (const room of rooms) {
    const [oldIssues, newIssues] = [issuesOf(old.roomSchema, room), issuesOf(roomSchema, room)]
    if (oldIssues.length === 0) oldAccepted++
    if (newIssues.length === 0) newAccepted++
    const [removed, added] = [without(oldIssues, newIssues), without(newIssues, oldIssues)]
    if (removed.length === 0 && added.length === 0) continue
    const change = `${verdict(oldIssues)} → ${verdict(newIssues)}`
    const key = JSON.stringify([change, messagesOf(removed), messagesOf(added)])
    const group = groups.get(key) ?? { count: 0, change, removed, added, room }
    groups.set(key, { ...group, count: group.count + 1 })
  }

  console.log(`${ref}: ${oldAccepted} of ${rooms.length} Rooms accepted`)
  console.log(`working tree: ${newAccepted} of ${rooms.length} Rooms accepted`)
  const differences = [...groups.values()].reduce((sum, { count }) => sum + count, 0)
  console.log(`${differences} differences in ${groups.size} groups, each shown by its first Room:`)
  for (const { count, change, removed, added, room } of [...groups.values()].toSorted((a, b) => b.count - a.count)) {
    console.log(`\n${change}: ${count}`)
    for (const line of removed) console.log(`  - ${line}`)
    for (const line of added) console.log(`  + ${line}`)
    console.log(`  ${JSON.stringify(room)}`)
  }
  console.log(`\nsurfacesOf: ${roomsWithOtherSurfaces.length} differences, the first shown by its Room:`)
  for (const room of roomsWithOtherSurfaces.slice(0, 1)) console.log(`  ${JSON.stringify(room)}`)
} finally {
  rmSync(directory, { recursive: true, force: true })
}
