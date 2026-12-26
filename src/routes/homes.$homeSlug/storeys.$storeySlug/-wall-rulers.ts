import { isInWall, type Room, stretchesOf } from '../../../domain/index.ts'
import { type Point, type Segment, segmentLength, segmentsOf } from '../../../lib/geometry/index.ts'
import { angleOf } from './-reading-angle.ts'

/** Whether an Opening breaks the Room's edge with the index. */
export const isBroken = ({ openings }: Room, edge: number): boolean => openings.some(opening => isInWall(opening, edge))

/** By edge of the Room's Footprint, the parts of it no Opening breaks: its Stretches, or the whole edge. */
export const unbrokenPartsOf = (room: Room): Segment[][] => {
  const stretches = stretchesOf(room)
  return segmentsOf(room.footprint).map((edge, i) => (isBroken(room, i) ? (stretches[i] ?? []) : [edge]))
}

/**
 * How far two rulers reach past the corner they meet at, so their round ends lap about the point where their middle lines
 * cross. Past a turn of 120° that point runs away from the corner, so each ends as it does at 120°.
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
  const segments = unbrokenPartsOf(room)
    .filter((_, i) => room.edges[i]?.kind !== 'open')
    .flat()
  return segments.map(segment => {
    const previous = segments.find(([, end]) => isSameCorner(end, segment[0]))
    const next = segments.find(([start]) => isSameCorner(start, segment[1]))
    return { segment, laps: [previous && lapAt(previous, segment), next && lapAt(segment, next)] }
  })
}
