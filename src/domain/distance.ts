import {
  fromFrameOf,
  hasThickOverlapWith,
  inFrameOf,
  type Point,
  type Segment,
  segmentsOf,
  signedArea
} from '../lib/geometry/index.ts'
import { solidOfFixture } from './fixture.ts'
import { boxesInPlaceOf, type Furnishing } from './furnishing.ts'
import { solidOfBox } from './piece.ts'
import type { Product } from './product.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'
import { isUnmeasured } from './unmeasured.ts'

/** A Piece's Distance in one direction, as the line seen from above it is measured along. */
export interface Distance {
  /** On the Piece. */
  from: Point
  /** On what is nearest to it. */
  to: Point
  /** Whether the Footprint is Unmeasured, as every Piece is set out from it, or the Fixture the Distance ends at. */
  isUnmeasured: boolean
}

/** What a Distance may end at: the Footprint, a Fixture or another Piece. */
interface Surrounding {
  /** Its edges seen from above, each with the free space to its left, as a Footprint's edges run. */
  edges: Segment[]
  isFootprint: boolean
  isUnmeasured: boolean
}

/** An edge a Distance may end at, in the frame of its direction: how far ahead each end lies, and how far to the right. */
interface EdgeAhead {
  edge: Segment
  /** How far to the right a way to it may run, at its ends and wherever the length of the way bends between them. */
  rights: number[]
  isUnmeasured: boolean
}

/** Less than this, in millimetres, is what rounding a turned part's corners leaves. */
const rounding = 0.01

/** Ways whose lengths differ by less than this, in millimetres, are equally short. */
const equalWithin = 1

/** How far ahead the line through the edge, which does not run straight ahead, lies at that far to the right. */
const aheadAt = ([[a1, r1], [a2, r2]]: Segment, right: number): number => a1 + ((a2 - a1) * (right - r1)) / (r2 - r1)

/** How far ahead the back and the front of a Piece's outline lie at some place across its breadth. */
interface Span {
  back: number
  front: number
}

/** The span of the convex outline at that far to the right. */
const spanAt = (outline: Segment[], right: number): Span => {
  const crossings = outline
    .filter(([[, r1], [, r2]]) => r1 !== r2 && (r1 - right) * (r2 - right) <= 0)
    .map(edge => aheadAt(edge, right))
  return { back: Math.min(...crossings), front: Math.max(...crossings) }
}

/** The edges of what surrounds the Piece that stand in front of the Piece with the outline in the frame of a direction. */
const edgesAheadOf = (surrounding: Surrounding, toFrame: (point: Point) => Point, outline: Segment[]): EdgeAhead[] => {
  const { edges, isFootprint } = surrounding
  const cornerRights = outline.map(([[, right]]) => right)
  const [leftmost, rightmost] = [Math.min(...cornerRights) + tolerance, Math.max(...cornerRights) - tolerance]
  return edges.flatMap(([start, end]): EdgeAhead[] => {
    const edge: Segment = [toFrame(start), toFrame(end)]
    const [[a1, r1], [a2, r2]] = edge
    // With the free space to its left, only an edge running from right to left ends a way ahead.
    if (r1 <= r2) return []
    // An edge of the Footprint running more along the direction than across it lies beside the Piece; at 45° it counts,
    // which the Tolerance keeps rounding from deciding.
    if (isFootprint && r1 - r2 < Math.abs(a2 - a1) - tolerance) return []
    const [from, to] = [Math.max(r2, leftmost), Math.min(r1, rightmost)]
    // What reaches beside the Piece by no more than the Tolerance does not stand in front of it, nor does an edge that
    // runs straight ahead but for rounding.
    if (to - from < rounding) return []
    const rights = [from, to, ...cornerRights.filter(right => right > from && right < to)]
    const isBehind = rights.every(right => {
      const { back, front } = spanAt(outline, right)
      // An edge of the Footprint within the Piece shows that it reaches out there; one of what stands at its back may
      // reach into it by the Tolerance.
      return aheadAt(edge, right) < (isFootprint ? back : (back + front) / 2)
    })
    return isBehind ? [] : [{ edge, rights, isUnmeasured: surrounding.isUnmeasured }]
  })
}

/**
 * The Distance of the box with the corners in the direction the frame runs in, or undefined where it touches what is
 * nearest or reaches out of the Footprint.
 */
const distanceAlong = (frame: Segment, corners: Point[], surroundings: Surrounding[]): Distance | undefined => {
  const toFrame = inFrameOf(frame)
  const toPlan = fromFrameOf(frame)
  const outline = segmentsOf(corners.map(toFrame))
  const edgesAhead = surroundings.flatMap(surrounding => edgesAheadOf(surrounding, toFrame, outline))
  const lengthAt = (edge: Segment, right: number): number => aheadAt(edge, right) - spanAt(outline, right).front
  const least = Math.min(...edgesAhead.flatMap(({ edge, rights }) => rights.map(right => lengthAt(edge, right))))
  if (least <= tolerance) return undefined

  const nearest = edgesAhead
    .map(({ rights, ...rest }) => ({
      ...rest,
      rights: rights.filter(right => lengthAt(rest.edge, right) < least + equalWithin)
    }))
    .filter(({ rights }) => rights.length > 0)
  const nearestRights = nearest.flatMap(({ rights }) => rights)
  const middle = (Math.min(...nearestRights) + Math.max(...nearestRights)) / 2
  // The middle may lie between two edges as near, such as those of two columns; then the way runs at the closer one.
  const [way] = nearest
    .map(({ rights, ...rest }) => ({
      ...rest,
      right: Math.min(Math.max(middle, Math.min(...rights)), Math.max(...rights))
    }))
    .toSorted((a, b) => Math.abs(a.right - middle) - Math.abs(b.right - middle))
  return (
    way && {
      from: toPlan([spanAt(outline, way.right).front, way.right]),
      to: toPlan([aheadAt(way.edge, way.right), way.right]),
      isUnmeasured: way.isUnmeasured
    }
  )
}

/**
 * The Distances of the Furnishing's Piece with the index: along the edge it is set out from, away from that edge into
 * the Room, back along it and towards it, leaving out a direction without one. Each is the shortest way over the
 * Piece's whole breadth, the middle one where several are equally short. A Piece without a box, which its Home's schema
 * rejects, has none.
 */
export const distancesOf = (
  room: RoomGeometry,
  furnishing: Furnishing,
  products: Product[],
  piece: number
): Distance[] => {
  const boxes = boxesInPlaceOf(room, furnishing, products)
  const box = boxes.find(other => other.piece === piece)?.box
  const edge = segmentsOf(room.footprint)[furnishing.pieces[piece]?.edge ?? -1]
  if (!box || !edge) return []
  const isFootprintUnmeasured = room.isFootprintMeasured === false
  const others = [
    ...room.fixtures.map(fixture => ({ solid: solidOfFixture(fixture), isUnmeasured: isUnmeasured(fixture) })),
    ...boxes
      .filter(other => other.piece !== piece)
      .map(other => ({ solid: solidOfBox(other.box), isUnmeasured: false }))
    // The Ceiling is left out, so a Piece cut to it counts with its whole box.
  ].filter(
    ({ solid: { outlines, bottom, top } }) =>
      Math.min(box.top, top) - Math.max(box.bottom, bottom) > tolerance &&
      !hasThickOverlapWith(box.corners, outlines, tolerance)
  )
  const surroundings: Surrounding[] = [
    { edges: segmentsOf(room.footprint), isFootprint: true, isUnmeasured: isFootprintUnmeasured },
    ...others.map(other => ({
      edges: other.solid.outlines.flatMap(outline =>
        segmentsOf(signedArea(outline) > 0 ? outline.toReversed() : outline)
      ),
      isFootprint: false,
      isUnmeasured: isFootprintUnmeasured || other.isUnmeasured
    }))
  ]
  const [[ax, ay], [bx, by]] = edge
  const [dx, dy] = [bx - ax, by - ay]
  const directions: Point[] = [
    [dx, dy],
    [-dy, dx],
    [-dx, -dy],
    [dy, -dx]
  ]
  return directions.flatMap(direction => distanceAlong([[0, 0], direction], box.corners, surroundings) ?? [])
}
