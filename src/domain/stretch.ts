import { pointAlong, type Segment, segmentLength, segmentsOf } from '../lib/geometry/index.ts'
import { isInWall, type WallOpening } from './opening.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'

/** A Stretch and the Openings bounding it: none at a corner of its Wall. */
interface Stretch {
  readonly segment: Segment
  readonly boundingOpenings: WallOpening[]
}

/** The Stretches of the edge with the Openings in it, each running the way the edge runs: none without an Opening. */
export const stretchesOf = (edge: Segment, openings: WallOpening[]): Stretch[] => {
  if (openings.length === 0) return []
  const stretches: Stretch[] = []
  let from = 0
  // The Opening reaching farthest along the Wall so far, where the next Stretch starts.
  let fromOpening: WallOpening | undefined
  const add = (to: number, toOpening?: WallOpening) => {
    if (to - from > tolerance)
      stretches.push({
        segment: [pointAlong(edge, from), pointAlong(edge, to)],
        boundingOpenings: [fromOpening, toOpening].filter(opening => opening !== undefined)
      })
  }
  for (const opening of openings.toSorted((a, b) => a.offset - b.offset)) {
    add(opening.offset, opening)
    if (opening.offset + opening.width > from) {
      from = opening.offset + opening.width
      fromOpening = opening
    }
  }
  add(segmentLength(edge))
  return stretches
}

/** For each edge of the Room's Footprint, in order, the parts of it no Opening breaks: its Stretches, or the whole edge. */
export const unbrokenPartsOf = ({ footprint, openings }: RoomGeometry): Segment[][] =>
  segmentsOf(footprint).map((edge, i) => {
    const openingsInWall = openings.filter(opening => isInWall(opening, i))
    return openingsInWall.length > 0 ? stretchesOf(edge, openingsInWall).map(({ segment }) => segment) : [edge]
  })
