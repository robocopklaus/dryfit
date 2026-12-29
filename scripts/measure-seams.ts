/**
 * `node scripts/measure-seams.ts`, about 40 s: the trial behind #352. How often **No overlap** misses a region that lies
 * across the seam where two polygons meet, for today's check of its thickness and three ways to change it. Each region is
 * also cut from one polygon without a seam, whose verdict 0.05 mm clear of the Tolerance is taken as right. "reaching"
 * takes the region as `isReachingInto` does and as the first commit of #351 did, against closing.
 */
import { difference, EndType, FillRule, inflatePaths, intersect, JoinType, type Paths64, union } from 'clipper2-ts'
// The trial measures inside the library, which its index.ts does not show.
// oxlint-disable-next-line no-restricted-imports
import { growBy, type Point, toScaledPath, unitsPerCoordinate } from '../src/lib/geometry/plane.ts'
// oxlint-disable-next-line no-restricted-imports
import { heightOnPlane, type Point3, seenFromAbove, splitAlong } from '../src/lib/geometry/space.ts'
import { randomFrom } from './generate-rooms.ts'

const random = randomFrom(11)
const int = (from: number, to: number): number => Math.round(from + random() * (to - from))

const isThickToday = (region: Paths64, tolerance = 5): boolean =>
  inflatePaths(region, (-unitsPerCoordinate / 2) * tolerance, JoinType.Round, EndType.Polygon).length > 0
const united = (region: Paths64): Paths64 => union(region, FillRule.NonZero)
const isThickClosed = (region: Paths64, tolerance = 5): boolean =>
  inflatePaths(
    united(inflatePaths(region, 2, JoinType.Miter, EndType.Polygon)),
    (-unitsPerCoordinate / 2) * tolerance - 2,
    JoinType.Round,
    EndType.Polygon
  ).length > 0

const measureSeam = (hasCornerOnSeam: boolean, isStrip: boolean): object => {
  const missed = { today: 0, uniteFirst: 0, uniteAfter: 0, close: 0 }
  const reportedWrongly = { today: 0, close: 0 }
  let [thick, thin] = [0, 0]
  for (let i = 0; i < 60_000; i++) {
    const [depth, x0] = [int(800, 3000), 2000]
    const [x1, middle] = [x0 + int(-1500, 1500), int(200, depth - 200)]
    const seamAt = (y: number): number => x0 + ((x1 - x0) * y) / depth
    const onSeam = Math.round(seamAt(middle))
    const west: Point[] = [
      [0, 0],
      [x0, 0],
      [x1, depth],
      [0, depth]
    ]
    const east: Point[][] = hasCornerOnSeam
      ? [
          [
            [x0, 0],
            [5000, 0],
            [5000, middle],
            [onSeam, middle]
          ],
          [
            [onSeam, middle],
            [5000, middle],
            [5000, depth],
            [x1, depth]
          ]
        ]
      : [
          [
            [x0, 0],
            [5000, 0],
            [5000, depth],
            [x1, depth]
          ]
        ]
    const [from, to, left, width] = [int(0, depth / 2), int(depth / 2 + 50, depth), -int(1, 6), int(5, 14)]
    const other: Point[] = isStrip
      ? [
          [Math.round(seamAt(from) + left), from],
          [Math.round(seamAt(from) + left) + width, from],
          [Math.round(seamAt(to) + left) + width, to],
          [Math.round(seamAt(to) + left), to]
        ]
      : [
          [int(-2000, 1900), -int(500, 4000)],
          [int(2100, 7000), -int(500, 4000)],
          [x0 + int(-8, 8), int(3, 25)]
        ]
    const cut = (polygons: Paths64): Paths64 => intersect([toScaledPath(other)], polygons, FillRule.NonZero)
    const whole = cut([
      toScaledPath([
        [0, 0],
        [5000, 0],
        [5000, depth],
        [0, depth]
      ])
    ])
    const polygons = [west, ...east].map(toScaledPath)
    const region = cut(polygons)
    if (isThickToday(whole, 5.05)) {
      thick++
      if (!isThickToday(region)) missed.today++
      if (!isThickToday(cut(united(polygons)))) missed.uniteFirst++
      if (!isThickToday(united(region))) missed.uniteAfter++
      if (!isThickClosed(region)) missed.close++
    } else if (!isThickToday(whole, 4.95)) {
      thin++
      if (isThickToday(region)) reportedWrongly.today++
      if (isThickClosed(region)) reportedWrongly.close++
    }
  }
  return { thick, missed, thin, reportedWrongly }
}

/** Two boxes sharing a strip along the slanted border of two or three Ceiling faces, up to 12 mm apart. */
const measureReaching = (): object => {
  // Where closing makes a region thick that is not without it, though it stays so at 5.02 mm.
  const splitByHairline = { today: 0, joined: 0 }
  const cases = 60_000
  for (let i = 0; i < cases; i++) {
    const [x0, depth, gap] = [int(1000, 3000), int(800, 3000), int(0, 12)]
    const [x1, middle] = [x0 + int(-400, 400), int(200, depth - 200)]
    const seamAt = (y: number): number => x0 + ((x1 - x0) * y) / depth
    const onSeam = Math.round(seamAt(middle)) + gap
    const [h1, h2, h3, rise] = [int(2000, 3000), int(2000, 3000), int(2000, 3000), int(-300, 300)]
    const faces: Point3[][] = [
      [
        [0, 0, h1],
        [x0, 0, h1 + rise],
        [x1, depth, h1 + rise],
        [0, depth, h1]
      ],
      [
        [x0 + gap, 0, h2],
        [5000, 0, h2],
        [5000, middle, h2],
        [onSeam, middle, h2]
      ],
      [
        [onSeam, middle, h3],
        [5000, middle, h3],
        [5000, depth, h3],
        [x1 + gap, depth, h3]
      ]
    ]
    const height = ([h1, h2, h3][int(0, 2)] ?? h1) - int(-20, 30)
    const [left, width, from, to] = [
      -10 * random(),
      4 + 10 * random(),
      (random() * depth) / 3,
      depth - (random() * depth) / 3
    ]
    const [start, end] = [seamAt(from) + left, seamAt(to) + left]
    const box = [
      toScaledPath([
        [start, from],
        [6000, from],
        [6000, to],
        [end, to]
      ])
    ]
    const other = [
      toScaledPath([
        [-500, from],
        [start + width, from],
        [end + width, to],
        [-500, to]
      ])
    ]
    const covers = faces.map(face => united([toScaledPath(seenFromAbove(face))]))
    const counted = covers.map((cover, j) =>
      difference(
        growBy(cover, 5),
        difference(covers.filter((_, k) => k !== j).flat(), cover, FillRule.NonZero),
        FillRule.NonZero
      )
    )
    const parts = faces.map((face, j) => {
      const heightAt = heightOnPlane(face)
      return splitAlong(counted[j] ?? [], point => heightAt(point) - height - 5)
    })
    const high = parts.flatMap(({ atLeastZero }) => atLeastZero)
    const low = difference(
      parts.flatMap(({ belowZero }) => belowZero),
      high,
      FillRule.NonZero
    )
    const within = intersect(box, other, FillRule.NonZero)
    const open = difference(box, counted.flat(), FillRule.NonZero)
    const isSplit = (region: Paths64): boolean => !isThickToday(region) && isThickClosed(region, 5.02)
    if (isSplit(difference(within, low, FillRule.NonZero))) splitByHairline.today++
    if (isSplit(intersect([...high, ...open], within, FillRule.NonZero))) splitByHairline.joined++
  }
  return { cases, splitByHairline }
}

/**
 * Cases a reference could take: a tooth of another polygon on an exact seam, its tip within 1 mm of it, whose overlap is
 * thicker than 6 mm, and how many of those today's check misses.
 */
const measureTeeth = (seed: number): object => {
  const next = randomFrom(seed)
  const whole = (from: number, to: number): number => Math.round(from + next() * (to - from))
  let [thick, missedToday, missedClosing] = [0, 0, 0]
  for (let i = 0; i < 3000; i++) {
    const [depth, x1, reach, half] = [whole(800, 3000), 2000 + whole(-1500, 1500), whole(5, 14), whole(3, 12)]
    const tip = Math.round(2000 + ((x1 - 2000) * reach) / depth) + whole(-1, 1)
    const other: Point[] = [
      [0, -2000],
      [5000, -2000],
      [5000, 0],
      [2000 + half, 0],
      [tip, reach],
      [2000 - half, 0],
      [0, 0]
    ]
    const cut = (...polygons: Point[][]): Paths64 =>
      intersect([toScaledPath(other)], polygons.map(toScaledPath), FillRule.NonZero)
    if (
      !isThickToday(
        cut([
          [0, 0],
          [5000, 0],
          [5000, depth],
          [0, depth]
        ]),
        6
      )
    )
      continue
    thick++
    const region = cut(
      [
        [0, 0],
        [2000, 0],
        [x1, depth],
        [0, depth]
      ],
      [
        [2000, 0],
        [5000, 0],
        [5000, depth],
        [x1, depth]
      ]
    )
    if (!isThickToday(region)) missedToday++
    if (!isThickClosed(region)) missedClosing++
  }
  return { seed, thick, missedToday, missedClosing }
}

console.log('a corner across an exact seam', measureSeam(false, false))
console.log('a corner across a seam with a rounded corner on it', measureSeam(true, false))
console.log('a strip along an exact seam', measureSeam(false, true))
console.log('a strip along a seam with a rounded corner on it', measureSeam(true, true))
console.log('reaching into, by #351 as merged and as first committed', measureReaching())
for (const seed of [1, 2, 3]) console.log('a tooth on an exact seam', measureTeeth(seed))
