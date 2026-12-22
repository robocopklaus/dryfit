import type { CSSProperties, ReactNode } from 'react'
import type { PieceBox } from '@/domain/index.ts'
import { cn } from 'cn'
import { type Point, pointAlong, type Segment, segmentLength } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'

/** The part of the Plan the page shows, in millimetres: its top left corner, its width and its height. */
export interface PlanBounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Where an element laid over the Plan lies so its middle lands on a point of the Plan, as CSS. */
export const placedAt = ({ left, top, width, height }: PlanBounds, [x, y]: Point): CSSProperties => ({
  left: `${((x - left) / width) * 100}%`,
  top: `${((top - y) / height) * 100}%`
})

interface SegmentLabelProps {
  readonly bounds: PlanBounds
  readonly segment: Segment
  /** How far to the left of the segment, as it runs, the label's middle lies on screen, as a CSS length. */
  readonly distance: string
  readonly className?: string
  readonly children: ReactNode
}

/**
 * A label midway along a segment and parallel to it, hidden from assistive technology. It reads left to right or bottom
 * to top, never upside down, and keeps its size on screen. Its box is as long as the segment on screen, and a label too
 * long for it wraps past an empty first item onto a second line its box cuts off, so it shows only while it fits along
 * its segment.
 */
const SegmentLabel = ({ bounds, segment, distance, className, children }: SegmentLabelProps) => {
  const length = segmentLength(segment)
  const [[ax, ay], [bx, by]] = segment
  // Clockwise on screen, as SVG counts y downward, and rounded, so the rounding error of a turned Piece's corners does
  // not decide which way a vertical label reads.
  const angle = Math.round((Math.atan2(ay - by, bx - ax) * 180_000) / Math.PI) / 1000
  const isReversed = angle >= 90 || angle < -90
  const readingAngle = isReversed ? angle - Math.sign(angle) * 180 : angle
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute flex h-lh flex-wrap justify-center overflow-hidden text-xs before:h-full before:content-['']",
        className
      )}
      style={{
        ...placedAt(bounds, pointAlong(segment, length / 2)),
        width: `${(length / bounds.width) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${readingAngle}deg) translateY(calc(${isReversed ? 1 : -1} * ${distance}))`
      }}
    >
      {children}
    </span>
  )
}

/** How far the middle of the length closest to a segment lies from it on screen, clear of a Wall's heavy line. */
const lengthInset = '0.75rem'

interface LengthProps {
  readonly bounds: PlanBounds
  /**
   * A segment with its Room to its left: an edge, the part of one an Opening breaks or a Stretch, running
   * counterclockwise around its Room's Footprint, or an edge of a Fixture running clockwise around it.
   */
  readonly segment: Segment
  /** Whether it lies outside its Room, to the right of the segment, instead of inside. */
  readonly isOutside?: boolean
  /** How many lines further from the segment than the closest length it lies. */
  readonly linesAway: number
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
  /** Whether an Unmeasured part enters the length, which then reads ≈ before its number. */
  readonly isUnmeasured?: boolean | undefined
}

/**
 * A segment's length in metres beside it, after ≈ where it is Unmeasured: inside its Room, which lies to the left of the
 * segment, so outside a Fixture whose edge it is, or outside its Room. It shows only while it fits along its segment, ≈
 * included.
 */
export const Length = ({ bounds, segment, isOutside, linesAway, metreFormat, isUnmeasured }: LengthProps) => {
  const size = metreFormat.format(segmentLength(segment) / 1000)
  return (
    <SegmentLabel
      bounds={bounds}
      segment={segment}
      distance={`${isOutside ? -1 : 1} * (${lengthInset} + ${linesAway}lh)`}
      className="text-muted-foreground tabular-nums"
    >
      {isUnmeasured ? m.unmeasuredSize({ size }) : size}
    </SegmentLabel>
  )
}

const midwayBetween = (from: Point, to: Point): Point => pointAlong([from, to], segmentLength([from, to]) / 2)

interface PieceNameProps {
  readonly bounds: PlanBounds
  readonly box: PieceBox
}

/** The Name of a Piece's Product in the middle of its outline, along its width, shown only while it fits that width. */
export const PieceName = ({ bounds, box: { corners, product } }: PieceNameProps) => {
  const [backStart, backEnd, frontEnd, frontStart] = corners
  if (!backStart || !backEnd || !frontEnd || !frontStart) return null
  return (
    <SegmentLabel
      bounds={bounds}
      segment={[midwayBetween(backStart, frontStart), midwayBetween(backEnd, frontEnd)]}
      distance="0px"
      className="whitespace-nowrap"
    >
      {product.name}
    </SegmentLabel>
  )
}
