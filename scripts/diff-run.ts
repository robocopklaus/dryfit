// Compares `roomSchema` at a git ref with the working tree, or with a second ref, on the Rooms the newer one generates,
// and `surfacesOf` on every Room whose shape the newer one accepts, grouping the Rooms they differ on. It compares
// `boxesOf`, with each box's conflicts, on a Furnishing generated for each such Room, unless either version rejects it
// with `footprintEdgesTooShort`: before #310 it never returns on an edge of no length. Each group of `roomSchema` also
// counts the messages both versions report, which tell why a Room rejected by both is rejected. Before its groups, each
// function shows how many lines the newer version adds and removes over all of them, by message for `roomSchema` and by
// what the line is about for the others, a box's conflict with the Product of its Piece and of the other Piece, if any,
// as a group shows only its first difference. Each group of `surfacesOf` holds Rooms that share a verdict in each
// version, and a group of Rooms both accept shows each of them; it and each group of `boxesOf`, of which the ten
// largest show, tell how far their corners move at most. All three load from src/domain/index.ts, so a ref must be from
// after `surfacesOf` was added, and the newer one generates its Rooms with scripts/generate-rooms.ts, so a second ref
// must be from after `hasValidShape` was added there. It skips `boxesOf` for a ref from before #308, and one from
// before #246 cuts no Piece to the Ceiling, so every cut one differs.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { z } from 'zod'
import type { Piece, Product, Room, Surface } from '../src/domain/index.ts'
import type { Point, Point3 } from '../src/lib/geometry/index.ts'
import { copySources } from './copy-sources.ts'
import { furnishingFor, type FurnishingWithProducts } from './generate-furnishings.ts'
import { without } from './without.ts'

type DomainModule = typeof import('../src/domain/index.ts')
type GeneratorModule = typeof import('./generate-rooms.ts')

const ref = z.string().min(1).parse(process.argv[2])
const newRef = z.string().min(1).optional().parse(process.argv[3])

/** The Room's issues as `path: message` lines. */
const issuesOf = (schema: DomainModule['roomSchema'], room: unknown): string[] =>
  schema.safeParse(room).error?.issues.map(({ path, message }) => `${path.join('.')}: ${message}`) ?? []

/** The message of an issue's line, without its path. */
const messageOf = (line: string): string => line.slice(line.indexOf(': ') + 2)

/** The messages of the lines, once each. */
const messagesOf = (lines: string[]): string[] => [...new Set(lines.map(messageOf))].toSorted()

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

/** The corners seen from above, at the height. */
const cornersAt = (corners: Point[], height: number): Point3[] => corners.map(([x, y]) => [x, y, height])

/**
 * The boxes as `box: corners` lines, each corner of the box at its bottom and its top, each face of a cut box as a
 * `cut face: corners and holes` line, and each box's conflicts as `message: conflict` lines, `box` counting the boxes,
 * `of` naming its Product and `piece` counting the Pieces, or why computing them threw.
 */
const boxLinesOf = (boxes: DomainModule['boxesOf'], room: Room, generated: FurnishingWithProducts): string[] =>
  linesOf(() =>
    boxes(room, generated.furnishing, generated.products).flatMap(
      ({ product: { name }, corners, bottom, top, cutFaces, conflicts }, box) => [
        `box: ${JSON.stringify({ box, product: name, corners: [bottom, top].flatMap(at => cornersAt(corners, at)) })}`,
        ...(cutFaces ?? []).map(
          ({ outline, holes }) => `cut face: ${JSON.stringify({ box, corners: outline, holes })}`
        ),
        ...conflicts.map(({ message, ...conflict }) => `${message}: ${JSON.stringify({ box, of: name, ...conflict })}`)
      ]
    )
  )

/** Whether the version's boxes carry their conflicts, as they do from #308 on, tried on a box in the Room. */
const isGivingConflicts = (domain: DomainModule, room: Room): boolean => {
  const piece: Piece = { product: 'Probe', edge: 0, offset: 0, distance: 0, turn: 0, elevation: 0 }
  const product: Product = { name: 'Probe', width: 100, depth: 100, height: 100 }
  return (
    'boxesOf' in domain &&
    domain.boxesOf(room, { name: 'Probe', pieces: [piece] }, [product]).every(box => 'conflicts' in box)
  )
}

/** What a surface's or a box's line is about, before its `: `. */
const subjectOf = (line: string): string => line.slice(0, line.indexOf(': '))

/** What the lines are about, once each. */
const subjectsOf = (lines: string[]): string[] => [...new Set(lines.map(subjectOf))].toSorted()

/** How many groups of `boxesOf` show, the largest ones, as each combination of conflicts makes a group. */
const boxGroupLimit = 10

/** A conflict's line, `of` naming the Product of its Piece and `product` that of the other Piece, if any. */
const conflictSchema = z.object({ of: z.string().optional(), product: z.string().optional() })

/** What a box's line is about, with the Products of a conflict, such as `pieceIsBlockedByPiece (Bed, Side table)`. */
const boxTopicOf = (line: string): string => {
  const subject = subjectOf(line)
  if (subject === 'throws') return subject
  const { of, product } = conflictSchema.parse(JSON.parse(line.slice(subject.length + 2)))
  return of === undefined ? subject : `${subject} (${product === undefined ? of : `${of}, ${product}`})`
}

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

const countIn = (topics: string[], topic: string): number => topics.filter(other => other === topic).length

/** How many lines about each topic the differences add and remove, such as `pieceRunsIntoPiece: +3 -1`. */
const tallyOf = (differences: Difference[], topicOf: (line: string) => string): string[] => {
  const added = differences.flatMap(difference => difference.added).map(topicOf)
  const removed = differences.flatMap(difference => difference.removed).map(topicOf)
  return [...new Set([...added, ...removed])]
    .toSorted()
    .map(topic => `${topic}: +${countIn(added, topic)} -${countIn(removed, topic)}`)
}

const directory = mkdtempSync(join(tmpdir(), 'diff-run-'))
try {
  const newRoot = newRef
    ? copySources(directory, newRef, 'src', 'scripts')
    : fileURLToPath(new URL('..', import.meta.url))
  const old: DomainModule = await import(
    pathToFileURL(join(copySources(directory, ref, 'src', 'scripts'), 'src/domain/index.ts')).href
  )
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
  let [oldAccepted, newAccepted, furnishingCount, pieceCount, cutPieceCount] = [0, 0, 0, 0, 0]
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
        const cutProducts = generated.products.filter(product => product.isCutToCeiling).map(({ name }) => name)
        cutPieceCount += generated.furnishing.pieces.filter(({ product }) => cutProducts.includes(product)).length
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
    const all = [...groups.values()].flatMap(({ differences }) => differences)
    const isSurfaces = name === 'surfacesOf'
    const isBoxes = name === 'boxesOf'
    if (isBoxes && skippedBy) {
      console.log(`\nboxesOf: skipped, ${skippedBy} is from before #308`)
      continue
    }
    const shown = isSurfaces ? ', or by every Room where both versions accept them' : ''
    const over = isBoxes
      ? ` over ${furnishingCount} Furnishings of ${pieceCount} Pieces, ${cutPieceCount} of a Product cut to the Ceiling`
      : ''
    const by = isBoxes ? 'Room and Furnishing' : 'Room'
    const which = isBoxes && groups.size > boxGroupLimit ? `the ${boxGroupLimit} largest each` : 'each'
    console.log(
      `\n${name}: ${all.length} differences in ${groups.size} groups${over}, ${which} shown by its first ${by}${shown}:`
    )
    const topicOf = isBoxes ? boxTopicOf : isSurfaces ? subjectOf : messageOf
    for (const line of tallyOf(all, topicOf)) console.log(`  ${line}`)
    const largestFirst = [...groups.values()].toSorted((a, b) => b.differences.length - a.differences.length)
    for (const { change, differences, kept, move } of isBoxes ? largestFirst.slice(0, boxGroupLimit) : largestFirst) {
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
