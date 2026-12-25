import type { CSSProperties } from 'react'
import type { Distance, PieceBox, SavedRoom } from '@/domain/index.ts'
import { isInWall, stretchesOf } from '@/domain/index.ts'
import { type Point, type Segment, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { type PlanBounds, placedAt } from './-plan-label.tsx'

/** How broad a ruler is on screen, twice as far as the closest length lies from its segment, so the number lies in its middle. */
const breadth = 24
/** How broad barrier tape is on screen. */
const tapeBreadth = 6

const angleOf = ([[ax, ay], [bx, by]]: Segment): number => (Math.atan2(ay - by, bx - ax) * 180) / Math.PI

/** Where a strip along a segment lies: its local x runs along the segment, y to the right of it. */
const stripAlong = (bounds: PlanBounds, segment: Segment, before: number, after: number): CSSProperties => ({
  ...placedAt(bounds, segment[0]),
  width: `calc(${(segmentLength(segment) / bounds.width) * 100}% + ${before + after}px)`,
  transformOrigin: '0 0',
  transform: `rotate(${angleOf(segment)}deg) translateX(${-before}px)`
})

interface TicksProps {
  readonly bounds: PlanBounds
  readonly length: number
}

/** Ticks each 100 mm, gone where they would lie closer than 4 px, and longer ones each 500 mm. */
const Ticks = ({ bounds, length }: TicksProps) => {
  const marks = Array.from({ length: Math.ceil(length / 100) - 1 }, (_, i) => (i + 1) * 100)
  const drawn = (isLong: boolean) =>
    marks
      .filter(at => (at % 500 === 0) === isLong)
      .map(at => `M${at} 0V10`)
      .join('')
  const apart = `min(100cqw, 100cqh * ${bounds.width / bounds.height}) * ${100 / bounds.width}`
  return [false, true].map(isLong => (
    <svg
      key={String(isLong)}
      viewBox={`0 0 ${length} 10`}
      preserveAspectRatio="none"
      className="absolute inset-x-0 top-0 w-full"
      style={{ height: isLong ? '6px' : `clamp(0px, (${apart} - 4px) * 999, 3px)` }}
    >
      <path d={drawn(isLong)} vectorEffect="non-scaling-stroke" className="stroke-ruler-print stroke-1" />
    </svg>
  ))
}

/** How far a ruler reaches past the corner between two edges, so its round end laps the next one's about their hinge. */
const lapAt = (edge: Segment, next: Segment): number => {
  const turn = ((((angleOf(edge) - angleOf(next)) % 360) + 540) % 360) - 180
  const bounded = Math.max(-120, Math.min(120, turn))
  return (breadth / 2) * (1 + Math.tan((bounded * Math.PI) / 360))
}

const isSame = ([ax, ay]: Point, [bx, by]: Point): boolean => Math.hypot(ax - bx, ay - by) < 1

interface WallRulersProps {
  readonly bounds: PlanBounds
  readonly room: SavedRoom
}

/** A ruler outside the Room's Footprint along each Stretch, and along each Wall no Opening breaks. */
export const WallRulers = ({ bounds, room }: WallRulersProps) => {
  const edges = segmentsOf(room.footprint)
  const stretches = stretchesOf(room)
  const isWall = (i: number) => room.edges[i]?.kind !== 'open'
  return edges.flatMap((edge, i) => {
    if (!isWall(i)) return []
    const before = (i + edges.length - 1) % edges.length
    const after = (i + 1) % edges.length
    const parts = room.openings.some(opening => isInWall(opening, i)) ? (stretches[i] ?? []) : [edge]
    return parts.map((part, j) => {
      const isJoinedBefore = isSame(part[0], edge[0]) && isWall(before)
      const isJoinedAfter = isSame(part[1], edge[1]) && isWall(after)
      const lapBefore = isJoinedBefore ? lapAt(edges[before] ?? edge, edge) : 0
      const lapAfter = isJoinedAfter ? lapAt(edge, edges[after] ?? edge) : 0
      return (
        <div
          key={`${i}-${j}`}
          className="absolute rounded-full border border-ruler-print bg-ruler"
          style={{ ...stripAlong(bounds, part, lapBefore, lapAfter), height: breadth }}
        >
          <div className="absolute top-0 bottom-0" style={{ left: lapBefore, right: lapAfter }}>
            <Ticks bounds={bounds} length={segmentLength(part)} />
          </div>
          {isJoinedBefore && <Hinge style={{ left: breadth / 2 - 3 }} />}
          {isJoinedAfter && <Hinge style={{ right: breadth / 2 - 3 }} />}
        </div>
      )
    })
  })
}

interface HingeProps {
  readonly style: CSSProperties
}

const Hinge = ({ style }: HingeProps) => (
  <span className="absolute size-1 rounded-full bg-[#b98a3c]" style={{ ...style, top: breadth / 2 - 3 }} />
)

interface DistanceRulerProps {
  readonly bounds: PlanBounds
  readonly distance: Distance
}

/** A Distance as a length of yellow ruler, its middle along the Distance. */
export const DistanceRuler = ({ bounds, distance: { from, to } }: DistanceRulerProps) => (
  <div className="pointer-events-none absolute" style={{ ...stripAlong(bounds, [from, to], 0, 0), height: 0 }}>
    <div className="absolute inset-x-0 -top-2.5 h-5 border border-ruler-print bg-ruler-yellow">
      <Ticks bounds={bounds} length={segmentLength([from, to])} />
    </div>
  </div>
)

interface BarrierTapeProps {
  readonly bounds: PlanBounds
  readonly box: PieceBox
}

/** Barrier tape inside the outline of a Piece that does not fit. */
export const BarrierTape = ({ bounds, box }: BarrierTapeProps) =>
  segmentsOf(box.corners).map((side, i) => (
    <div key={i} className="pointer-events-none absolute" style={{ ...stripAlong(bounds, side, 0, 0), height: 0 }}>
      <div
        className="absolute inset-x-0 bg-barrier-tape [background-size:auto]"
        style={{
          height: tapeBreadth,
          bottom: 0,
          // A Piece hanging above the Floor is dashed, so its tape has gaps.
          maskImage: box.bottom > 0 ? 'repeating-linear-gradient(90deg, #000 0 14px, transparent 14px 21px)' : undefined
        }}
      />
    </div>
  ))
