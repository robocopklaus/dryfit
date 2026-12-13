import { pointAlong, type Segment, segmentLength, segmentsOf } from '../lib/geometry/index.ts'
import type { WallOpening } from './opening.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'

/**
 * For each edge of the Room's Footprint, in order, its Stretches, each running the way its edge runs: none for an Open
 * edge or a Wall without an Opening.
 */
export const stretchesOf = ({ footprint, openings }: RoomGeometry): Segment[][] =>
  segmentsOf(footprint).map((edge, i) => {
    const openingsInWall = openings.filter((opening): opening is WallOpening => 'edge' in opening && opening.edge === i)
    if (openingsInWall.length === 0) return []
    const stretches: Segment[] = []
    const add = (from: number, to: number) => {
      if (to - from > tolerance) stretches.push([pointAlong(edge, from), pointAlong(edge, to)])
    }
    let from = 0
    for (const { offset, width } of openingsInWall.toSorted((a, b) => a.offset - b.offset)) {
      add(from, offset)
      from = Math.max(from, offset + width)
    }
    add(from, segmentLength(edge))
    return stretches
  })
