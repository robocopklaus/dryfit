import { z } from 'zod'
import {
  hasEnclosedArea,
  hasNoThickOverlapEitherWay,
  isCounterclockwise,
  segmentLength,
  segmentsOf
} from '../lib/geometry/index.ts'
import { wallFinishSchema } from './finish.ts'
import { length, millimetres, tolerance } from './tolerance.ts'

export const footprintCorner = z.tuple([millimetres, millimetres])
export const footprintSchema = z.array(footprintCorner).min(3)
/**
 * The Footprint's edges by the index of their start corner: a Wall, with a Finish where
 * it differs from the Room's `wallFinish`, or an Open edge with an optional Railing.
 */
export const edgesSchema = z.array(
  z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('wall'), finish: wallFinishSchema.optional() }),
    z.strictObject({ kind: z.literal('open'), railing: length.optional() })
  ])
)
export type Corner = z.infer<typeof footprintCorner>
export type FootprintEdge = z.infer<typeof edgesSchema>[number]

/** Minimum size: whether every edge is at least as long as the Tolerance. */
const hasNoShortEdges = (footprint: Corner[]): boolean =>
  segmentsOf(footprint).every(edge => segmentLength(edge) >= tolerance)

/**
 * Reports the Footprint's problems, each check relying on the ones before it. Returns whether later checks can use
 * the Footprint: a clockwise one they still can.
 */
export const canUseFootprint = (footprint: Corner[], report: (message: string) => void): boolean => {
  if (!hasNoShortEdges(footprint)) {
    report('footprintEdgesTooShort')
    return false
  }
  if (!hasEnclosedArea(footprint, tolerance)) {
    report('footprintMustEncloseArea')
    return false
  }
  if (!isCounterclockwise(footprint, tolerance)) report('footprintMustBeCounterclockwise')
  // A reversed Footprint is reported as clockwise only, so the check reads it counterclockwise.
  if (hasNoThickOverlapEitherWay(footprint, tolerance)) return true
  report('footprintMustNotIntersectItself')
  return false
}

/** Whether there is an edge for every corner, each running from its corner to the next. */
export const hasEdgePerCorner = (footprint: Corner[], edges: FootprintEdge[]): boolean =>
  edges.length === footprint.length
