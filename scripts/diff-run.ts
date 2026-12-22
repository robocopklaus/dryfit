// Compares `roomSchema` at a git ref with the working tree, or with a second ref, on the Rooms the newer one generates,
// and `surfacesOf` on every Room whose shape the newer one accepts, grouping the Rooms they differ on. It compares
// `boxesOf`, with what each box runs into, on a Furnishing generated for each such Room, unless either version rejects
// it with `footprintEdgesTooShort`: before #310 it never returns on an edge of no length. Each group of `roomSchema`
// also counts the messages both versions report, which tell why a Room rejected by both is rejected. Each group of
// `surfacesOf` holds Rooms that share a verdict in each version, and a group of Rooms both accept shows each of them;
// it and each group of `boxesOf` tell how far their corners move at most. All three load from src/domain/index.ts, so a
// ref must be from after `surfacesOf` was added, and the newer one generates its Rooms with scripts/generate-rooms.ts,
// so a second ref must be from after `hasValidShape` was added there. It skips `boxesOf` for a ref from before #308.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { z } from 'zod'
import type { Furnishing, Piece, Product, Room, Surface } from '../src/domain/index.ts'
import type { Point, Point3 } from '../src/lib/geometry/index.ts'
import { randomFrom } from './generate-rooms.ts'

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

/** The lines, or why computing them threw. */
const linesOf = (compute: () => string[]): string[] => {
  try {
    return compute()
  } catch (error) {
    return [`throws: ${String(error)}`]
  }
}

/** The Room's surfaces as `term: corners and holes` lines, or why computing them threw. */
const surfaceLinesOf = (surfaces: DomainModule['surfacesOf'], room: Room): string[] =>
  linesOf(() => surfaces(room).map(({ term, ...shape }) => `${term}: ${JSON.stringify(shape)}`))

/** A Furnishing generated for a Room, and the Products its Pieces name. */
interface FurnishingWithProducts {
  furnishing: Furnishing
  products: Product[]
}

const random = randomFrom(2)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

/**
 * Four Pieces of three generated Products at random places in the Room, so that some reach out of it or above its
 * Ceiling, or run into its Fixtures or into each other. About one in ten names no Product or no edge, and gets no box.
 * Each Room whose shape the newer version accepts gets one, whatever the verdicts, so it gets the same one every run.
 */
const furnishingFor = ({ footprint }: Room): FurnishingWithProducts => {
  const products = [1, 2, 3].map((n): Product => ({
    name: `Product ${n}`,
    width: integer(300, 2500),
    depth: integer(300, 1200),
    height: integer(400, 3000)
  }))
  const pieces = Array.from({ length: 4 }, (): Piece => {
    const lack = random()
    return {
      product: lack < 0.05 ? 'No product' : `Product ${integer(1, 3)}`,
      edge: lack >= 0.05 && lack < 0.1 ? footprint.length : integer(0, footprint.length - 1),
      offset: integer(0, 5000),
      distance: integer(0, 2000),
      turn: random() < 0.5 ? 0 : integer(0, 359),
      elevation: random() < 0.8 ? 0 : integer(0, 2500)
    }
  })
  return { furnishing: { name: 'Generated', pieces }, products }
}

/** The corners seen from above, at the height. */
const cornersAt = (corners: Point[], height: number): Point3[] => corners.map(([x, y]) => [x, y, height])

/**
 * The boxes as `box: corners` lines, each corner of the box at its bottom and its top, and what each box runs into as
 * `message: conflict` lines, `box` counting the boxes and `piece` the Pieces, or why computing them threw.
 */
const boxLinesOf = (boxes: DomainModule['boxesOf'], room: Room, generated: FurnishingWithProducts): string[] =>
  linesOf(() =>
    boxes(room, generated.furnishing, generated.products).flatMap(
      ({ product: { name }, corners, bottom, top, conflicts }, box) => [
        `box: ${JSON.stringify({ box, product: name, corners: [bottom, top].flatMap(at => cornersAt(corners, at)) })}`,
        ...conflicts.map(({ message, ...conflict }) => `${message}: ${JSON.stringify({ box, ...conflict })}`)
      ]
    )
  )

/** Whether the version's boxes carry what they run into, as they do from #308 on, tried on a box in the Room. */
const isGivingConflicts = (domain: DomainModule, room: Room): boolean => {
  const piece: Piece = { product: 'Probe', edge: 0, offset: 0, distance: 0, turn: 0, elevation: 0 }
  const product: Product = { name: 'Probe', width: 100, depth: 100, height: 100 }
  return (
    'boxesOf' in domain &&
    domain.boxesOf(room, { name: 'Probe', pieces: [piece] }, [product]).every(box => 'conflicts' in box)
  )
}

/** What the lines are about, before their `: `, once each. */
const subjectsOf = (lines: string[]): string[] =>
  [...new Set(lines.map(line => line.slice(0, line.indexOf(': '))))].toSorted()

const verdict = (issues: string[]): string => (issues.length === 0 ? 'accepted' : 'rejected')

/** The corners, the holes' included, of the surfaces or boxes the lines show of the term. */
const cornersOf = (lines: string[], term: string): Point3[] =>
  lines
    .filter(line => line.startsWith(`${term}: `))
    .flatMap(line => {
      const { corners = [], holes = [] }: Partial<Pick<Surface, 'corners' | 'holes'>> = JSON.parse(
        line.slice(term.length + 2)
      )
      return [...corners, ...holes.flat()]
    })

/** The largest gap between one of the points and the nearest of the others. */
const largestGap = (from: Point3[], to: Point3[]): number =>
  Math.max(...from.map(p => Math.min(...to.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))))

/**
 * How far a Room's surfaces or boxes move from one version to the other: the largest distance from a corner of either
 * version to the nearest corner the other shows of the same term, unchanged ones included, so a surface may gain or
 * lose corners, or appear or vanish beside others of its term. Infinite when one version shows a term the other does
 * not, or when computing them threw. A line without corners, such as a box's conflict, moves nothing.
 */
const largestMove = (oldLines: string[], newLines: string[]): number => {
  const lines = [...oldLines, ...newLines]
  if (lines.some(line => line.startsWith('throws: '))) return Infinity
  return Math.max(
    0,
    ...subjectsOf(lines).map(term => {
      const [before, after] = [cornersOf(oldLines, term), cornersOf(newLines, term)]
      return Math.max(largestGap(before, after), largestGap(after, before))
    })
  )
}

/** A Room, or a Room with its Furnishing, and the lines one version has and the other lacks. */
interface Difference {
  removed: string[]
  added: string[]
  room: unknown
}

/**
 * Rooms that differ the same way, how many report each message in both versions, and how far their surfaces or boxes
 * move at most.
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
  const probe = rooms.filter(hasValidShape).find(room => issuesOf(current.roomSchema, room).length === 0)
  const skippedBy = [ref, newRef ?? 'working tree'].find(
    (_, i) => !probe || !isGivingConflicts(i === 0 ? old : current, probe)
  )

  const [schemaGroups, surfaceGroups, boxGroups] = [
    new Map<string, Group>(),
    new Map<string, Group>(),
    new Map<string, Group>()
  ]
  /**
   * Adds the difference, the messages its Room keeps and how far its surfaces or boxes move to the group of Rooms that
   * differ alike, which the key names.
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
  let [oldAccepted, newAccepted, furnishingCount, pieceCount] = [0, 0, 0, 0]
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
      const generated = furnishingFor(room)
      if (!skippedBy && ![...oldIssues, ...newIssues].includes('footprint: footprintEdgesTooShort')) {
        furnishingCount++
        pieceCount += generated.furnishing.pieces.length
        const [oldBoxes, newBoxes] = [
          boxLinesOf(old.boxesOf, room, generated),
          boxLinesOf(current.boxesOf, room, generated)
        ]
        const [boxesRemoved, boxesAdded] = [without(oldBoxes, newBoxes), without(newBoxes, oldBoxes)]
        const boxSubjects = subjectsOf([...boxesRemoved, ...boxesAdded]).join(', ')
        const difference = { removed: boxesRemoved, added: boxesAdded, room: { room, ...generated } }
        if (boxSubjects) addTo(boxGroups, boxSubjects, boxSubjects, difference, [], largestMove(oldBoxes, newBoxes))
      }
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
  for (const [name, groups] of Object.entries({
    roomSchema: schemaGroups,
    surfacesOf: surfaceGroups,
    boxesOf: boxGroups
  })) {
    const count = [...groups.values()].reduce((sum, group) => sum + group.differences.length, 0)
    const isSurfaces = name === 'surfacesOf'
    const isBoxes = name === 'boxesOf'
    if (isBoxes && skippedBy) {
      console.log(`\nboxesOf: skipped, ${skippedBy} is from before #308`)
      continue
    }
    const shown = isSurfaces ? ', or by every Room where both versions accept them' : ''
    const over = isBoxes ? ` over ${furnishingCount} Furnishings of ${pieceCount} Pieces` : ''
    const by = isBoxes ? 'Room and Furnishing' : 'Room'
    console.log(
      `\n${name}: ${count} differences in ${groups.size} groups${over}, each shown by its first ${by}${shown}:`
    )
    for (const { change, differences, kept, move } of [...groups.values()].toSorted(
      (a, b) => b.differences.length - a.differences.length
    )) {
      console.log(`\n${change}: ${differences.length}`)
      if (isSurfaces || isBoxes) console.log(`  largest corner move: ${move.toFixed(2)} mm`)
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
