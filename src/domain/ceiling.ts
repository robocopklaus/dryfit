import { z } from 'zod'
import {
  hasEnclosedArea,
  hasNoThickOverlapEitherWay,
  hasThickOverlapWith,
  isPlanar,
  seenFromAbove
} from '../lib/geometry/index.ts'
import { millimetres, tolerance } from './tolerance.ts'

const ceilingCorner = z.tuple([millimetres, millimetres, millimetres])
export const ceilingSchema = z.array(z.array(ceilingCorner).min(3))
export type CeilingCorner = z.infer<typeof ceilingCorner>

/**
 * Reports a Ceiling face's problems, each check relying on the ones before it. Returns whether later checks can use
 * the face: one that is not planar or too low they still can.
 */
export const canUseFace = (face: CeilingCorner[], report: (message: string) => void): boolean => {
  if (!hasEnclosedArea(seenFromAbove(face), tolerance)) {
    report('ceilingFacesMustEncloseArea')
    return false
  }
  if (!hasNoThickOverlapEitherWay(seenFromAbove(face), tolerance)) {
    report('ceilingFacesMustNotIntersectThemselves')
    return false
  }
  if (!isPlanar(face, tolerance)) report('ceilingFacesMustBePlanar')
  if (face.some(([, , height]) => height < tolerance)) report('ceilingFacesTooLow')
  return true
}

/** No overlap: whether the face overlaps any one of the earlier faces seen from above by more than the Tolerance. */
export const hasThickOverlapWithEarlierFaces = (face: CeilingCorner[], earlierFaces: CeilingCorner[][]): boolean =>
  earlierFaces.some(earlier => hasThickOverlapWith(seenFromAbove(face), [seenFromAbove(earlier)], tolerance))
