// A brute-force reference for the criterion that an Opening in a Wall stays below the Ceiling (ADR 0001), run with
// `node scripts/reference-below-ceiling.ts`. It samples each top every 0.5 mm, and where a face comes within the
// Tolerance or leaves it between two samples, and applies the criterion directly: a point of the top is too high when
// it lies within the Tolerance of some face seen from above and no such face's plane, raised by the Tolerance, reaches
// it. It compares that with `roomSchema` on Rooms from `generateRooms`: as generated, with every Window in a Wall
// resloped near the Ceiling, and narrowed and resloped for steep tops. It counts where they agree, where the reference
// flips between 4 and 6 mm (within 1 mm of the boundary), and prints every other Opening they disagree on, with how long
// the stretch the reference finds too high is and the Room's other issues, so a reader can tell whether the Room is
// valid apart from the disagreement. It ends with those disagreements counted by which side rejects and by kind, each
// with its longest stretch too high.
import { type Room, roomSchema, type WallOpening } from '../src/domain/index.ts'
import { generateRooms, hasValidShape } from './generate-rooms.ts'
import { type Point, type Point3, toPoint, distanceToRegion, planeOf } from './reference-geometry.ts'

/**
 * How far each point of the top lies above the highest face within the tolerance of it, if any is: every 0.5 mm, and
 * where a face comes within the tolerance or leaves it between two of those points, at the last point within it, found
 * by halving, as a stretch narrower than 0.5 mm where only that face lies near would fall between them.
 */
const excessesAlong = ([a, b]: [Point3, Point3], faces: Point3[][], tolerance: number): number[] => {
  const pointAt = (t: number): Point => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
  const isNear = (face: Point3[], t: number): boolean => distanceToRegion(pointAt(t), face.map(toPoint)) <= tolerance
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2))
  const samples = Array.from({ length: steps + 1 }, (_, k) => k / steps)
  const lastNear = samples.slice(1).flatMap((t, k) => {
    const previous = samples[k] ?? 0
    return faces.flatMap(face => {
      if (isNear(face, previous) === isNear(face, t)) return []
      let [near, far] = isNear(face, previous) ? [previous, t] : [t, previous]
      for (let i = 0; i < 40; i++) {
        const middle = (near + far) / 2
        if (isNear(face, middle)) near = middle
        else far = middle
      }
      return [near]
    })
  })
  return [...samples, ...lastNear].map(t => {
    const near = faces.filter(face => isNear(face, t))
    if (near.length === 0) return -Infinity
    return a[2] + t * (b[2] - a[2]) - Math.max(...near.map(face => planeOf(face)(pointAt(t)) + tolerance))
  })
}

const isBelow = (top: [Point3, Point3], faces: Point3[][], tolerance: number): boolean =>
  excessesAlong(top, faces, tolerance).every(excess => excess <= 0)

const along = (a: Point, b: Point, distance: number): Point => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [a[0] + ((b[0] - a[0]) * distance) / length, a[1] + ((b[1] - a[1]) * distance) / length]
}

/** The top of an Opening in a Wall, read from the Room as ADR 0001 and GLOSSARY.md describe it. */
const topOf = (room: Room, opening: WallOpening): [Point3, Point3] | undefined => {
  const [a, b] = [room.footprint[opening.edge], room.footprint[(opening.edge + 1) % room.footprint.length]]
  if (!a || !b || (a[0] === b[0] && a[1] === b[1])) return undefined
  const bottom = opening.kind === 'window' ? opening.sill : 0
  const farHeight = (opening.kind === 'window' ? opening.farHeight : undefined) ?? opening.height
  return [
    [...along(a, b, opening.offset), bottom + opening.height],
    [...along(a, b, opening.offset + opening.width), bottom + farHeight]
  ]
}

let seed = 7
/** A seeded generator of numbers in (0, 1), apart from the one `generateRooms` draws from. */
const random = (): number => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

/** The highest face height above the point among the faces within 5 mm of it. */
const ceilingAt = (point: Point, faces: Point3[][]): number | undefined => {
  const near = faces.filter(face => distanceToRegion(point, face.map(toPoint)) <= 5)
  return near.length > 0 ? Math.max(...near.map(face => planeOf(face)(point))) : undefined
}

/** Each Window in a Wall with its far top drawn near the Ceiling above its far side, and its near top below. */
const resloped = (room: Room): Room => ({
  ...room,
  openings: room.openings.map(opening => {
    if ('face' in opening || opening.kind !== 'window') return opening
    const top = topOf(room, opening)
    const [near, far] = top ?? []
    if (!near || !far) return opening
    const [nearCeiling, farCeiling] = [ceilingAt(toPoint(near), room.ceiling), ceilingAt(toPoint(far), room.ceiling)]
    if (nearCeiling === undefined || farCeiling === undefined) return opening
    const farHeight = Math.round(farCeiling - opening.sill + (random() * 2 - 1) * (random() < 0.8 ? 12 : 400))
    const height = Math.round(Math.max(0, nearCeiling - opening.sill - random() * 600))
    return farHeight < 0 ? opening : { ...opening, height, farHeight }
  })
})

/** Each Window in a Wall narrowed to at most 30 % of its width, for steep tops once resloped. */
const narrowed = (room: Room): Room => ({
  ...room,
  openings: room.openings.map(opening =>
    'face' in opening || opening.kind !== 'window'
      ? opening
      : { ...opening, width: Math.max(1, Math.round(opening.width * random() * 0.3)) }
  )
})

const generated = generateRooms(20000, 1).filter(hasValidShape)
const rooms = [
  ...generated,
  ...generated.map(resloped).filter(hasValidShape),
  ...generated.map(narrowed).map(resloped).filter(hasValidShape)
]
const counts = { checked: 0, sloped: 0, rejected: 0, agree: 0, withinBoundary: 0 }

/** The disagreements of one side and kind, and the longest stretch of a top the reference finds too high among them. */
interface Disagreements {
  count: number
  longestTooHighMm: number
}

const disagreementsByGroup: Record<string, Disagreements> = {}
for (const room of rooms) {
  const issues = roomSchema.safeParse(room).error?.issues ?? []
  // The criterion reads the Ceiling only when every face is usable, and the Wall only when the Footprint is.
  const isCeilingUsable = !issues.some(({ message }) =>
    ['ceilingFacesMustEncloseArea', 'ceilingFacesMustNotIntersectThemselves'].includes(message)
  )
  if (!isCeilingUsable || issues.some(({ path }) => path[0] === 'footprint') || room.ceiling.length === 0) continue
  for (const [i, opening] of room.openings.entries()) {
    if ('face' in opening) continue
    const isOwn = ({ path }: (typeof issues)[number]): boolean => path[0] === 'openings' && path[1] === i
    const messages = issues.filter(isOwn).map(({ message }) => message)
    // An earlier check of the Opening keeps the criterion from running.
    if (messages.some(message => message !== 'openingsMustStayBelowCeiling')) continue
    const top = topOf(room, opening)
    if (!top) continue
    const [isDomainBelow, isReferenceBelow] = [messages.length === 0, isBelow(top, room.ceiling, 5)]
    counts.checked++
    if (top[0][2] !== top[1][2]) counts.sloped++
    if (!isDomainBelow) counts.rejected++
    if (isDomainBelow === isReferenceBelow) counts.agree++
    else if (isBelow(top, room.ceiling, 4) !== isBelow(top, room.ceiling, 6)) counts.withinBoundary++
    else {
      const excesses = excessesAlong(top, room.ceiling, 5)
      const tooHighMm = excesses.filter(excess => excess > 0).length / 2
      const otherIssues = issues
        .filter(issue => !isOwn(issue))
        .map(({ path, message }) => `${path.join('.')}: ${message}`)
      const excess = Math.max(...excesses)
      console.log(JSON.stringify({ isDomainBelow, kind: opening.kind, top, tooHighMm, excess, otherIssues }))
      const group = `roomSchema ${isDomainBelow ? 'accepts' : 'rejects'} ${opening.kind}`
      const { count, longestTooHighMm } = disagreementsByGroup[group] ?? { count: 0, longestTooHighMm: 0 }
      disagreementsByGroup[group] = { count: count + 1, longestTooHighMm: Math.max(longestTooHighMm, tooHighMm) }
    }
  }
}
console.log(counts)
console.log(disagreementsByGroup)
