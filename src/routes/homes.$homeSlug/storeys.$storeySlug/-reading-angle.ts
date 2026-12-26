import type { Segment } from '@/lib/geometry/index.ts'

interface Reading {
  /** The label's angle in degrees, clockwise on screen, from -90, bottom to top, up to but not including 90. */
  readonly angle: number
  /** Whether the label reads against the way the segment runs. */
  readonly isReversed: boolean
}

/**
 * Which way a segment of the Plan runs on screen, in degrees, clockwise from left to right, as SVG counts y downward. It
 * is rounded, as a rounding error in the corners of a turned Piece may tilt an upright label to either side, and so would
 * decide which way it reads.
 */
export const angleOf = ([[ax, ay], [bx, by]]: Segment): number =>
  Math.round((Math.atan2(ay - by, bx - ax) * 180_000) / Math.PI) / 1000

/** How a label parallel to a segment of the Plan reads: left to right or bottom to top, never upside down. */
export const readingOf = (segment: Segment): Reading => {
  const angle = angleOf(segment)
  const isReversed = angle >= 90 || angle < -90
  return { angle: isReversed ? angle - Math.sign(angle) * 180 : angle, isReversed }
}
