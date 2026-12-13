/**
 * Plane geometry with a tolerance: points, polygons and the regions they enclose, seen from above, and faces in space
 * given by their corners with a height. Every test lets measurements be off by the tolerance it takes.
 */
export {
  coveredArea,
  cutHoles,
  distanceToBoundary,
  distanceToRegion,
  fromFrameOf,
  hasEnclosedArea,
  hasNoThickOverlapEitherWay,
  hasThickOverlapWith,
  inFrameOf,
  isCounterclockwise,
  isInside,
  isRectangle,
  type Point,
  pointAlong,
  type PolygonWithHoles,
  type Segment,
  segmentLength,
  segmentsOf,
  sharedBorders,
  signedArea,
  stretchWithin
} from './plane.ts'
export {
  heightOnFace,
  heightsAlong,
  isBelowFaces,
  isPlanar,
  liftedOntoFaces,
  normalOf,
  type Point3,
  isReachingAboveWithin,
  seenFromAbove
} from './space.ts'
