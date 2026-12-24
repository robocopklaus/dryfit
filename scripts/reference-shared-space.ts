/** The space a box shares with what it is placed against, as the brute-force reference measures it. */
import type { PieceBox } from '../src/domain/index.ts'
import { distanceToBoundary, isInside, type Point } from './reference-geometry.ts'

/** What a box is placed against: its outline seen from above, its bottom and its top over a point. */
export interface Solid {
  outline: Point[]
  bottom: number
  topAt: (point: Point) => number
  /** Whether its top is level, so the shared space's height needs checking only once. */
  isTopLevel: boolean
}

/** The polygon clipped to the inside of the convex one, by Sutherland and Hodgman. */
const clipped = (polygon: Point[], convex: Point[]): Point[] => {
  const area = convex.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = convex[(i + 1) % convex.length] ?? [x, y]
    return sum + x * nextY - nextX * y
  }, 0)
  const side = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number =>
    Math.sign(area) * ((bx - ax) * (y - ay) - (by - ay) * (x - ax))
  return convex.reduce((kept, a, i) => {
    const b = convex[(i + 1) % convex.length] ?? a
    return kept.flatMap((point, j) => {
      const previous = kept.at(j - 1) ?? point
      const [isIn, isPreviousIn] = [side(a, b, point) >= 0, side(a, b, previous) >= 0]
      const t = side(a, b, previous) / (side(a, b, previous) - side(a, b, point))
      const crossing: Point = [previous[0] + t * (point[0] - previous[0]), previous[1] + t * (point[1] - previous[1])]
      if (isIn) return isPreviousIn ? [point] : [crossing, point]
      return isPreviousIn ? [crossing] : []
    })
  }, polygon)
}

/** Points of a disc around its centre: the centre and three rings of 24. */
const discAround = ([x, y]: Point, radius: number): Point[] => [
  [x, y],
  ...[radius / 3, (2 * radius) / 3, radius].flatMap(ring =>
    Array.from({ length: 24 }, (_, k): Point => {
      const angle = (k * Math.PI) / 12
      return [x + ring * Math.cos(angle), y + ring * Math.sin(angle)]
    })
  )
]

/**
 * Whether the space the box shares with the solid is more than the tolerance high all over a disc wider than the
 * tolerance seen from above: a disc inside both outlines over which the shared space's top lies more than the tolerance
 * above its bottom, which is level.
 */
const isSharingThickly = (box: PieceBox, solid: Solid, tolerance: number): boolean => {
  const radius = tolerance / 2
  const bottom = Math.max(box.bottom, solid.bottom)
  const topAt = (point: Point): number => Math.min(box.top, solid.topAt(point))
  const isHighEnough = (centre: Point): boolean =>
    discAround(centre, radius).every(point => topAt(point) - bottom > tolerance)
  if (box.top - bottom <= tolerance) return false
  const shared = clipped(solid.outline, box.corners)
  if (shared.length < 3) return false
  const [xs, ys] = [shared.map(([x]) => x), shared.map(([, y]) => y)]
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5)
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.5) {
      const centre: Point = [x, y]
      // The cheapest test first, as most centres fail it where the Ceiling lies low.
      if (topAt(centre) - bottom <= tolerance) continue
      // A centre on the grid stands for those within half a step of it, so one exactly a radius from an outline counts.
      // The box, with the fewest corners, first.
      if (
        [box.corners, solid.outline].some(
          polygon => !isInside(centre, polygon) || distanceToBoundary(centre, polygon) < radius
        )
      )
        continue
      if (solid.isTopLevel) return true
      if (isHighEnough(centre)) return true
    }
  return false
}

/** How often a reference and the domain layer agree. */
type Tally = Record<'checked' | 'turned' | 'reported' | 'agree' | 'withinBoundary' | 'disagree', number>

export const newTally = (): Tally => ({
  checked: 0,
  turned: 0,
  reported: 0,
  agree: 0,
  withinBoundary: 0,
  disagree: 0
})

/** Counts how the domain's verdict and the reference's compare, printing every case they disagree on. */
export const compareSharedSpace = (
  tally: Tally,
  isDomainOverlapping: boolean,
  box: PieceBox,
  solid: Solid,
  isTurned: boolean,
  details: object
): void => {
  const isReferenceOverlapping = isSharingThickly(box, solid, 5)
  tally.checked++
  if (isTurned) tally.turned++
  if (isDomainOverlapping) tally.reported++
  if (isDomainOverlapping === isReferenceOverlapping) tally.agree++
  else if (isSharingThickly(box, solid, 4) !== isSharingThickly(box, solid, 6)) tally.withinBoundary++
  else {
    tally.disagree++
    const { cutFaces: _cutFaces, ...shown } = box
    console.log(JSON.stringify({ isDomainOverlapping, box: shown, ...details }))
  }
}
