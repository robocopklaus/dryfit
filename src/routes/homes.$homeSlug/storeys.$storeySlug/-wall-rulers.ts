import { planLengthsOf, type Room } from '../../../domain/index.ts'
import { type Point, type Segment, segmentLength } from '../../../lib/geometry/index.ts'
import { angleOf } from './-reading-angle.ts'

/**
 * How far two rulers reach past the corner they meet at, in halves of their breadth, so their round ends lap about the
 * point where their middle lines cross. Past a turn of 120° that point runs away from the corner, so each ends as it does at 120°.
 */
const lapAt = (ruler: Segment, next: Segment): number => {
  const turn = ((angleOf(ruler) - angleOf(next) + 540) % 360) - 180
  const bounded = Math.max(-120, Math.min(120, turn))
  return 1 + Math.tan((bounded * Math.PI) / 360)
}

/** Whether both are the same corner of a Footprint, but for rounding. */
const isSameCorner = (a: Point, b: Point): boolean => segmentLength([a, b]) < 1

export interface WallRuler {
  /** The Stretch or the whole Wall it lies along. */
  readonly segment: Segment
  /**
   * How far it reaches past the start and the end of its segment, in halves of its breadth; undefined where it meets no
   * other ruler, beside an Opening or an Open edge.
   */
  readonly laps: [before: number | undefined, after: number | undefined]
}

/** The rulers along the Room's Walls: one along each Stretch, and one along each Wall no Opening breaks. */
export const wallRulersOf = (room: Room): WallRuler[] => {
  const segments = planLengthsOf(room)
    .filter(({ kind }) => kind === 'unbrokenWall' || kind === 'stretch')
    .map(({ segment }) => segment)
  return segments.map(segment => {
    const previous = segments.find(([, end]) => isSameCorner(end, segment[0]))
    const next = segments.find(([start]) => isSameCorner(start, segment[1]))
    return { segment, laps: [previous && lapAt(previous, segment), next && lapAt(segment, next)] }
  })
}
