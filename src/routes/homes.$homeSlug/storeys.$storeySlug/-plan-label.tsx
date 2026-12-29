import type { CSSProperties, ReactNode } from 'react'
import type { Distance, PieceBox } from '@/domain/index.ts'
import { cn } from 'cn'
import { type Point, pointAlong, type Segment, segmentLength } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { numberedPieceOf, pieceNumberOf } from './-piece-text.ts'
import { readingOf } from './-reading-angle.ts'

/** The part of the Plan the page shows, in millimetres: its top left corner, its width and its height. */
export interface PlanBounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Where a point of the Plan lies in an element laid over it, as CSS. */
export const placedAt = ({ left, top, width, height }: PlanBounds, [x, y]: Point): CSSProperties => ({
  left: `${((x - left) / width) * 100}%`,
  top: `${((top - y) / height) * 100}%`
})

/** Cuts what an element as large as the Plan holds off at the outline, as CSS. */
export const clippedTo = (bounds: PlanBounds, outline: Point[]): CSSProperties => {
  const corners = outline.map(corner => placedAt(bounds, corner)).map(({ left, top }) => `${left} ${top}`)
  return { clipPath: `polygon(${corners.join(', ')})` }
}

/**
 * One line of text that hides what does not fit its width: an item too long for it wraps past an empty first one onto a
 * second line, which is cut off.
 */
const fittingLine = "flex h-lh flex-wrap justify-center overflow-hidden before:h-full before:content-['']"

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
 * A label midway along a segment and parallel to it. Its box is as long as the segment on screen, so it shows only while
 * it fits along its segment.
 */
const SegmentLabel = ({ bounds, segment, distance, className, children }: SegmentLabelProps) => {
  const length = segmentLength(segment)
  const { angle, isReversed } = readingOf(segment)
  return (
    <span
      // Assistive technology cannot see what a length measures, and the page lists the Products a name would tell.
      aria-hidden
      className={cn(fittingLine, 'pointer-events-none absolute text-xs', className)}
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

/** How far the middle of the length closest to a segment lies from it on screen, in pixels, clear of a Wall's heavy line. */
export const lengthInset = 12
/** How much further out the next length outside a Room lies on screen, in pixels, clear of the ruler along the Wall. */
const outerLineStep = 22

/** What a length lies on: the print of a ruler, or a patch in one of the mat's colours, which hides what lies beneath. */
const groundStyles = {
  ruler: 'text-ruler-print',
  mat: 'rounded-sm bg-mat',
  'mat-inside': 'rounded-sm bg-mat-inside'
}

/** Formats metres to the centimetre in the page's locale. */
export const newMetreFormat = (): Intl.NumberFormat =>
  new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** A segment's length in metres, after ≈ where it is Unmeasured. */
export const lengthText = (segment: Segment, metreFormat: Intl.NumberFormat, isUnmeasured: boolean): string => {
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
  readonly isUnmeasured: boolean
  /** Without one, it lies on what the Plan shows there. */
  readonly ground?: keyof typeof groundStyles
}

/**
 * A segment's length in metres beside it, after ≈ where it is Unmeasured: inside its Room, which lies to the left of the
 * segment, so outside a Fixture whose edge it is, or outside its Room. It shows only while it fits along its segment, ≈
 * included.
 */
export const Length = ({ bounds, segment, isOutside, linesAway, metreFormat, isUnmeasured, ground }: LengthProps) => (
  <SegmentLabel
    bounds={bounds}
    segment={segment}
    distance={`${isOutside ? -1 : 1} * (${lengthInset}px + ${linesAway} * ${isOutside ? `${outerLineStep}px` : '1lh'})`}
    className="font-medium tabular-nums"
  >
    <span className={ground && groundStyles[ground]}>{lengthText(segment, metreFormat, isUnmeasured)}</span>
  </SegmentLabel>
)

interface PieceNameProps {
  readonly bounds: PlanBounds
  readonly box: PieceBox
  readonly isPicked: boolean
  /** Whether it carries its number too. */
  readonly isNumbered: boolean
}

/**
 * The Name of a Piece's Product in the middle of its outline, along its width, shown only while it fits that width, on a
 * Piece with barrier tape the width between the tape. With a number behind the Name that does not fit, the number stands
 * alone, shown only while it fits itself.
 */
export const PieceName = ({
  bounds,
  box: { corners, product, piece, conflicts },
  isPicked,
  isNumbered
}: PieceNameProps) => {
  const [backStart, backEnd, frontEnd, frontStart] = corners
  if (!backStart || !backEnd || !frontEnd || !frontStart) return null
  // Dark on the yellow of the Piece picked; any other lies on a patch, as that yellow may lie beneath it.
  const ground = isPicked ? groundStyles.ruler : groundStyles['mat-inside']
  return (
    <SegmentLabel
      bounds={bounds}
      segment={[midwayBetween(backStart, frontStart), midwayBetween(backEnd, frontEnd)]}
      distance="0px"
      // The tape reaches 6 px into the outline, and the label keeps 2 px clear of it.
      className={cn('whitespace-nowrap tabular-nums', conflicts.length > 0 && 'px-2')}
    >
      {isNumbered ? (
        <>
          {/* Shares the line with Name and number, which leave it next to no width, and has all of it once they wrap. It is
              hidden itself, so `scripts/plan-labels.ts` finds it as the box that cuts the number off. */}
          <span aria-hidden className={cn(fittingLine, 'grow basis-0')}>
            <span className={ground}>{pieceNumberOf(piece)}</span>
          </span>
          <span className="grow-9999 text-center">
            <span className={ground}>{numberedPieceOf(product.name, piece)}</span>
          </span>
        </>
      ) : (
        <span className={ground}>{product.name}</span>
      )}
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
 * A Distance's length in metres in the middle of its ruler, after ≈ where it is Unmeasured. It always shows, unlike the
 * Plan's other lengths: on a ruler too short for it, it starts at the Piece and reaches past the ruler's end.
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
        // Turned the way the ruler runs, so it grows from the Piece; the number inside is turned back where that is upside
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
