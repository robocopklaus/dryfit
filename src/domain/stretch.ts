import { pointAlong, type Segment, segmentLength, segmentsOf } from '../lib/geometry/index.ts'
import type { WallOpening } from './opening.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'

/** A Stretch and the Openings bounding it: none at a corner of its Wall. */
export interface BoundedStretch {
  readonly stretch: Segment
  readonly boundingOpenings: WallOpening[]
}

/** {@link stretchesOf}, each Stretch with the Openings bounding it. */
export const boundedStretchesOf = ({ footprint, openings }: RoomGeometry): BoundedStretch[][] =>
  segmentsOf(footprint).map((edge, i) => {
    const openingsInWall = openings.filter((opening): opening is WallOpening => 'edge' in opening && opening.edge === i)
    if (openingsInWall.length === 0) return []
    const stretches: BoundedStretch[] = []
    let from = 0
    // The Opening reaching farthest along the Wall so far, where the next Stretch starts.
    let fromOpening: WallOpening | undefined
    const add = (to: number, toOpening?: WallOpening) => {
      if (to - from > tolerance)
        stretches.push({
          stretch: [pointAlong(edge, from), pointAlong(edge, to)],
          boundingOpenings: [fromOpening, toOpening].filter(opening => opening !== undefined)
        })
    }
    for (const opening of openingsInWall.toSorted((a, b) => a.offset - b.offset)) {
      add(opening.offset, opening)
      if (opening.offset + opening.width > from) {
        from = opening.offset + opening.width
        fromOpening = opening
      }
    }
    add(segmentLength(edge))
    return stretches
  })

/**
 * For each edge of the Room's Footprint, in order, its Stretches, each running the way its edge runs: none for an Open
 * edge or a Wall without an Opening.
 */
export const stretchesOf = (room: RoomGeometry): Segment[][] =>
  boundedStretchesOf(room).map(stretches => stretches.map(({ stretch }) => stretch))
