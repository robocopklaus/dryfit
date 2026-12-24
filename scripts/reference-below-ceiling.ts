// A brute-force reference for the criterion that an Opening in a Wall stays below the Ceiling (ADR 0001), run with
// `node scripts/reference-below-ceiling.ts [count] [seed]` on `count` Rooms from `generateRooms`, 20000 by default, which
// take about 3 minutes; `seed` is 1 by default. It samples each top every 0.5 mm, and around each point where a face comes within the Tolerance or
// leaves it between two samples, and applies the criterion directly: a point of the top is too high when it lies within
// the Tolerance of some face seen from above and no such face's plane, raised by the Tolerance, reaches it. It compares
// that with `roomSchema` on those of them with a valid shape: as generated, with every Window in a Wall resloped near
// the Ceiling, and narrowed and resloped for steep tops. It counts where they agree, where the reference flips between
// 4 and 6 mm (within 1 mm of the boundary), and prints every other Opening they disagree on, with how long the stretch
// the reference finds too high is and the Room's other issues, so a reader can tell whether the Room is valid apart
// from the disagreement. It counts those disagreements by which side rejects and by kind too, each with its longest
// stretch too high.
import { type Room, roomSchema, type WallOpening } from '../src/domain/index.ts'
import { generateRooms, hasValidShape } from './generate-rooms.ts'
import { type Point, type Point3, toPoint, distanceToRegion, planeOf } from './reference-geometry.ts'

/** How far points of a top lie above the Ceiling: every 0.5 mm, and around where a face comes near or leaves. */
interface Excesses {
  regular: number[]
  atFlips: number[]
}

/**
 * How far each point of the top lies above the highest face within the tolerance of it, if any is: every 0.5 mm, and
 * where a face lies within the tolerance at one of two neighbouring points and not at the other, at the last point
 * within it and the first beyond it, found by halving, as a stretch narrower than 0.5 mm where only another face lies
 * near would fall between them.
 */
const excessesAlong = ([a, b]: [Point3, Point3], faces: Point3[][], tolerance: number): Excesses => {
  const pointAt = (t: number): Point => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
  const regions = faces.map(face => face.map(toPoint))
  const nearAt = (t: number): boolean[] => regions.map(region => distanceToRegion(pointAt(t), region) <= tolerance)
  const excessAt = (t: number, near: boolean[]): number => {
    const heights = faces.filter((_, i) => near[i]).map(face => planeOf(face)(pointAt(t)) + tolerance)
    return heights.length === 0 ? -Infinity : a[2] + t * (b[2] - a[2]) - Math.max(...heights)
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2))
  const samples = Array.from({ length: steps + 1 }, (_, k) => ({ t: k / steps, near: nearAt(k / steps) }))
  const flips = samples.slice(1).flatMap(({ t, near }, k) => {
    const previous = samples[k] ?? { t: 0, near }
    return regions.flatMap((region, i) => {
      if (previous.near[i] === near[i]) return []
      let [inside, beyond] = previous.near[i] ? [previous.t, t] : [t, previous.t]
      for (let step = 0; step < 40; step++) {
        const middle = (inside + beyond) / 2
        if (distanceToRegion(pointAt(middle), region) <= tolerance) inside = middle
        else beyond = middle
      }
      return [inside, beyond]
    })
  })
  return {
    regular: samples.map(({ t, near }) => excessAt(t, near)),
    atFlips: flips.map(t => excessAt(t, nearAt(t)))
  }
}

const isBelow = (top: [Point3, Point3], faces: Point3[][], tolerance: number): boolean => {
  const { regular, atFlips } = excessesAlong(top, faces, tolerance)
  return [...regular, ...atFlips].every(excess => excess <= 0)
}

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

const roomSeed = Number(process.argv[3] ?? 1)
let seed = roomSeed + 6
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

const generated = generateRooms(Number(process.argv[2] ?? 20000), roomSeed).filter(hasValidShape)
const rooms = [
  ...generated,
  ...generated.map(resloped).filter(hasValidShape),
  ...generated.map(narrowed).map(resloped).filter(hasValidShape)
]
const counts = { checked: 0, sloped: 0, rejected: 0, agree: 0, withinBoundary: 0, disagree: 0 }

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
      counts.disagree++
      const { regular, atFlips } = excessesAlong(top, room.ceiling, 5)
      // Counted on the regular points only, each standing for 0.5 mm.
      const tooHighMm = regular.filter(excess => excess > 0).length / 2
      const otherIssues = issues
        .filter(issue => !isOwn(issue))
        .map(({ path, message }) => `${path.join('.')}: ${message}`)
      const excess = Math.max(...regular, ...atFlips)
      console.log(JSON.stringify({ isDomainBelow, kind: opening.kind, top, tooHighMm, excess, otherIssues }))
      const group = `roomSchema ${isDomainBelow ? 'accepts' : 'rejects'} ${opening.kind}`
      const { count, longestTooHighMm } = disagreementsByGroup[group] ?? { count: 0, longestTooHighMm: 0 }
      disagreementsByGroup[group] = { count: count + 1, longestTooHighMm: Math.max(longestTooHighMm, tooHighMm) }
    }
  }
}
if (counts.disagree > 0) console.log(JSON.stringify(disagreementsByGroup))
console.log(JSON.stringify({ tallies: { 'tops of Openings': counts } }))
