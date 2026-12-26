import type { CSSProperties } from 'react'
import { type Distance, isInWall, type PieceBox, type SavedRoom, stretchesOf } from '@/domain/index.ts'
import { type Point, type Segment, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { clippedTo, lengthInset, type PlanBounds, placedAt } from './-plan-label.tsx'
import { angleOf } from './-reading-angle.ts'

/** Whether an Opening breaks the Room's edge with the index. */
export const isBroken = ({ openings }: SavedRoom, edge: number): boolean =>
  openings.some(opening => isInWall(opening, edge))

/** By edge of the Room's Footprint, the parts of it no Opening breaks: its Stretches, or the whole edge. */
export const unbrokenPartsOf = (room: SavedRoom): Segment[][] => {
  const stretches = stretchesOf(room)
  return segmentsOf(room.footprint).map((edge, i) => (isBroken(room, i) ? (stretches[i] ?? []) : [edge]))
}

/** How broad the ruler along a Wall is on screen, in pixels, so the length closest to the Wall lies in its middle. */
const rulerBreadth = 2 * lengthInset

interface Strip {
  /** How broad it is on screen, in pixels. */
  readonly breadth: number
  /** How far to the right of its segment, as that runs, it starts on screen, in pixels. */
  readonly across: number
  /** How far it reaches past the start and the end of its segment on screen, in pixels. */
  readonly laps?: [before: number, after: number]
}

/** A strip along a segment, as CSS: its left end lies at the segment's start and its top towards the segment's left. */
const stripAlong = (
  bounds: PlanBounds,
  segment: Segment,
  { breadth, across, laps: [before, after] = [0, 0] }: Strip
): CSSProperties => ({
  ...placedAt(bounds, segment[0]),
  width: `calc(${(segmentLength(segment) / bounds.width) * 100}% + ${before + after}px)`,
  height: breadth,
  transformOrigin: '0 0',
  transform: `rotate(${angleOf(segment)}deg) translate(${-before}px, ${across}px)`
})

interface TicksProps {
  readonly bounds: PlanBounds
  /** The length they measure, from its start, in millimetres. */
  readonly length: number
}

/** Ticks each 100 mm, which go where they would lie closer than 4 px on screen, and longer ones each 500 mm. */
const Ticks = ({ bounds, length }: TicksProps) => {
  const marks = Array.from({ length: Math.ceil(length / 100) - 1 }, (_, i) => (i + 1) * 100)
  // As wide as the Plan is on screen (`-plan-view.tsx`), over its width in steps of 100 mm.
  const apart = `min(100cqw, 100cqh * ${bounds.width / bounds.height}) * ${100 / bounds.width}`
  return [false, true].map(isLong => (
    <svg
      key={String(isLong)}
      viewBox={`0 0 ${length} 1`}
      preserveAspectRatio="none"
      className="absolute inset-x-0 top-0 w-full"
      // The long ones end short of the number's foot, and the factor makes the short ones' height all or nothing.
      style={{ height: isLong ? 6 : `clamp(0px, (${apart} - 4px) * 999, 4px)` }}
    >
      <path
        d={marks
          .filter(mark => (mark % 500 === 0) === isLong)
          .map(mark => `M${mark} 0V1`)
          .join('')}
        vectorEffect="non-scaling-stroke"
        className="stroke-ruler-print stroke-1"
      />
    </svg>
  ))
}

/**
 * How far two rulers reach past the corner they meet at, so their round ends lap about the point where their middle lines
 * cross. Past a turn of 120° that point runs away from the corner, so each ends as it does at 120°.
 */
const lapAt = (ruler: Segment, next: Segment): number => {
  const turn = ((angleOf(ruler) - angleOf(next) + 540) % 360) - 180
  const bounded = Math.max(-120, Math.min(120, turn))
  return lengthInset * (1 + Math.tan((bounded * Math.PI) / 360))
}

/** Whether both are the same corner of a Footprint, but for rounding. */
const isSameCorner = (a: Point, b: Point): boolean => segmentLength([a, b]) < 1

interface HingeProps {
  /** The end of the ruler it lies at, in the middle of the end's round. */
  readonly at: 'left' | 'right'
}

const Hinge = ({ at }: HingeProps) => (
  <span
    className="absolute size-1 rounded-full bg-ruler-hinge"
    style={{ [at]: lengthInset - 2, top: lengthInset - 2 }}
  />
)

interface WallRulersProps {
  readonly bounds: PlanBounds
  readonly room: SavedRoom
}

/**
 * A ruler outside the Room's Footprint along each Stretch, and along each Wall no Opening breaks. Its inner edge is the
 * Wall; its breadth says nothing about how thick the wall is. Rulers that meet at a corner have their hinge there, and any
 * other end, beside an Opening or an Open edge, is round without one.
 */
export const WallRulers = ({ bounds, room }: WallRulersProps) => {
  const rulers = unbrokenPartsOf(room)
    .filter((_, i) => room.edges[i]?.kind !== 'open')
    .flat()
  return rulers.map((ruler, i) => {
    const [start, end] = ruler
    const previous = rulers.find(other => isSameCorner(other[1], start))
    const next = rulers.find(other => isSameCorner(other[0], end))
    const before = previous ? lapAt(previous, ruler) : 0
    const after = next ? lapAt(ruler, next) : 0
    return (
      <div
        key={i}
        // It cuts off the ticks beside its round ends.
        className="absolute overflow-clip rounded-full bg-ruler inset-ring inset-ring-ruler-print"
        style={stripAlong(bounds, ruler, { breadth: rulerBreadth, across: 0, laps: [before, after] })}
      >
        <div className="absolute inset-y-0" style={{ left: before, right: after }}>
          <Ticks bounds={bounds} length={segmentLength(ruler)} />
        </div>
        {previous && <Hinge at="left" />}
        {next && <Hinge at="right" />}
      </div>
    )
  })
}

interface DistanceRulerProps {
  readonly bounds: PlanBounds
  readonly distance: Distance
}

/** A Distance as a length of yellow ruler, its middle along the Distance. */
export const DistanceRuler = ({ bounds, distance: { from, to } }: DistanceRulerProps) => (
  <div
    className="pointer-events-none absolute bg-ruler-yellow inset-ring inset-ring-ruler-print"
    style={stripAlong(bounds, [from, to], { breadth: 20, across: -10 })}
  >
    <Ticks bounds={bounds} length={segmentLength([from, to])} />
  </div>
)

interface BarrierTapeProps {
  readonly bounds: PlanBounds
  /** The box of a Piece that does not fit. */
  readonly box: PieceBox
}

/**
 * Barrier tape inside a Piece's outline, so the Piece looks no larger than it is. On one hanging above the Floor it has
 * gaps, as the outline of such a Piece is dashed.
 */
export const BarrierTape = ({ bounds, box: { corners, bottom } }: BarrierTapeProps) => (
  <div className="absolute inset-0" style={clippedTo(bounds, corners)}>
    {segmentsOf(corners).map((side, i) => (
      <div
        key={i}
        className={`absolute bg-barrier-tape ${bottom > 0 ? 'mask-[repeating-linear-gradient(90deg,#000_0_14px,transparent_14px_21px)]' : ''}`}
        style={stripAlong(bounds, side, { breadth: 6, across: -6 })}
      />
    ))}
  </div>
)
