import type { CSSProperties, ReactNode } from 'react'
import type { Distance, PieceBox } from '@/domain/index.ts'
import { cn } from 'cn'
import { type Point, pointAlong, type Segment, segmentLength } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { readingOf } from './-reading-angle.ts'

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

const midwayBetween = (from: Point, to: Point): Point => pointAlong([from, to], segmentLength([from, to]) / 2)

interface SegmentLabelProps {
  readonly bounds: PlanBounds
  readonly segment: Segment
  /** How far to the left of the segment, as it runs, the label's middle lies on screen, as a CSS length. */
  readonly distance: string
  readonly className?: string
  readonly children: ReactNode
}

/**
 * A label midway along a segment and parallel to it. Its box is as long as the segment on screen, and a label too long
 * for it wraps past an empty first item onto a second line its box cuts off, so it shows only while it fits along its
 * segment.
 */
const SegmentLabel = ({ bounds, segment, distance, className, children }: SegmentLabelProps) => {
  const length = segmentLength(segment)
  const { angle, isReversed } = readingOf(segment)
  return (
    <span
      // Assistive technology cannot see what a length measures, and the page lists the Products a name would tell.
      aria-hidden
      className={cn(
        "pointer-events-none absolute flex h-lh flex-wrap justify-center overflow-hidden text-xs before:h-full before:content-['']",
        className
      )}
      style={{
        ...placedAt(bounds, midwayBetween(...segment)),
        width: `${(length / bounds.width) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(calc(${isReversed ? 1 : -1} * ${distance}))`
      }}
    >
      {children}
    </span>
  )
}

/** How far the middle of the length closest to a segment lies from it on screen, clear of a Wall's heavy line. */
const lengthInset = '0.75rem'

/** A segment's length in metres, after ≈ where it is Unmeasured. */
const lengthText = (segment: Segment, metreFormat: Intl.NumberFormat, isUnmeasured = false): string => {
  const size = metreFormat.format(segmentLength(segment) / 1000)
  return isUnmeasured ? m.unmeasuredSize({ size }) : size
}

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
  /** Whether it is printed on a ruler. */
  readonly isPrinted?: boolean
  /** Whether it lies on a patch in the Footprint's colour, as a picked Piece may lie beneath. */
  readonly isOnPatch?: boolean
}

/**
 * A segment's length in metres beside it, after ≈ where it is Unmeasured: inside its Room, which lies to the left of the
 * segment, so outside a Fixture whose edge it is, or outside its Room. It shows only while it fits along its segment, ≈
 * included.
 */
export const Length = ({
  bounds,
  segment,
  isOutside,
  linesAway,
  metreFormat,
  isUnmeasured,
  isPrinted,
  isOnPatch
}: LengthProps) => (
  <SegmentLabel
    bounds={bounds}
    segment={segment}
    distance={`${isOutside ? -1 : 1} * (${lengthInset} + ${linesAway} * ${isOutside ? '1.375rem' : '1lh'})`}
    className={cn('font-medium tabular-nums', isPrinted ? 'text-ruler-print' : 'text-foreground')}
  >
    {/* On the mat's colour, so a line or a neighbouring Wall's ruler beneath leaves it readable. */}
    <span className={cn(isOutside && !isPrinted && 'rounded-sm bg-mat', isOnPatch && 'rounded-sm bg-mat-inside')}>
      {lengthText(segment, metreFormat, isUnmeasured)}
    </span>
  </SegmentLabel>
)

interface ProductNameProps {
  readonly bounds: PlanBounds
  readonly box: PieceBox
  readonly isPicked: boolean
}

/** The Name of a Piece's Product in the middle of its outline, along its width, shown only while it fits that width. */
export const ProductName = ({ bounds, box: { corners, product }, isPicked }: ProductNameProps) => {
  const [backStart, backEnd, frontEnd, frontStart] = corners
  if (!backStart || !backEnd || !frontEnd || !frontStart) return null
  return (
    <SegmentLabel
      bounds={bounds}
      segment={[midwayBetween(backStart, frontStart), midwayBetween(backEnd, frontEnd)]}
      distance="0px"
      className={cn('whitespace-nowrap', isPicked && 'text-ruler-print')}
    >
      <span className={isPicked ? undefined : 'rounded-sm bg-mat-inside'}>{product.name}</span>
    </SegmentLabel>
  )
}

interface DistanceLengthProps {
  readonly bounds: PlanBounds
  readonly distance: Distance
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
}

/**
 * A Distance's length in metres in the middle of its line, after ≈ where it is Unmeasured. It always shows, unlike the
 * Plan's other lengths: on a line too short for it, it starts at the Piece and reaches past the line's end.
 */
export const DistanceLength = ({ bounds, distance: { from, to, isUnmeasured }, metreFormat }: DistanceLengthProps) => {
  const { angle, isReversed } = readingOf([from, to])
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute flex h-lh min-w-fit origin-left justify-center text-xs font-medium whitespace-nowrap tabular-nums"
      style={{
        ...placedAt(bounds, from),
        width: `${(segmentLength([from, to]) / bounds.width) * 100}%`,
        // Turned the way the line runs, so it grows from the Piece; the number inside is turned back where that is upside
        // down.
        transform: `translateY(-50%) rotate(${isReversed ? angle + 180 : angle}deg)`
      }}
    >
      <span className={cn('rounded-sm bg-ruler-yellow px-0.5 text-ruler-print', isReversed && 'rotate-180')}>
        {lengthText([from, to], metreFormat, isUnmeasured)}
      </span>
    </span>
  )
}
