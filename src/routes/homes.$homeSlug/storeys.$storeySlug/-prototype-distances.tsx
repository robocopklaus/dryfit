// PROTOTYPE for #339, throwaway: how far the picked Piece stands from its surroundings.
import { Link } from '@tanstack/react-router'
import type { PieceBox, SavedFurnishing, SavedRoom } from '@/domain/index.ts'
import { hasThickOverlapWith, type Point, type Segment, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { svgPoint } from './-plan-line.tsx'

const tolerance = 5

export interface Distance {
  from: Point
  to: Point
  isUnmeasured: boolean
}

/** How far along the direction the edges cross the line at `c` across it. */
const crossings = (edges: Segment[], c: number) =>
  edges.flatMap(([[a1, c1], [a2, c2]]) =>
    c1 !== c2 && (c1 - c) * (c2 - c) <= 0 ? [a1 + ((a2 - a1) * (c - c1)) / (c2 - c1)] : []
  )

/** In the four directions along and across the Piece's edge, over its whole breadth, the way to the nearest part. */
export const distancesOf = (
  room: SavedRoom,
  furnishing: SavedFurnishing,
  boxes: PieceBox[],
  picked: number
): Distance[] => {
  const box = boxes[picked]
  const edge = segmentsOf(room.footprint)[furnishing.pieces[picked]?.edge ?? -1]
  if (!box || !edge) return []
  const length = segmentLength(edge)
  const [ux, uy] = [(edge[1][0] - edge[0][0]) / length, (edge[1][1] - edge[0][1]) / length]
  const isSharing = (bottom: number, top: number) => Math.min(box.top, top) - Math.max(box.bottom, bottom) > tolerance
  const isFootprintUnmeasured = room.isFootprintMeasured === false
  const others = [
    ...room.fixtures.flatMap(fixture =>
      isSharing(
        fixture.kind === 'beam' ? fixture.lowerEdge : 0,
        fixture.kind === 'plinth' ? fixture.upperEdge : Infinity
      )
        ? [{ outline: fixture.outline, isUnmeasured: 'isMeasured' in fixture && fixture.isMeasured === false }]
        : []
    ),
    ...boxes.flatMap((other, i) =>
      i !== picked && isSharing(other.bottom, other.top) ? [{ outline: other.corners, isUnmeasured: false }] : []
    )
    // What the Piece runs into is reported beside the Plan; the distance is to what lies beyond it.
  ].filter(({ outline }) => !hasThickOverlapWith(box.corners, [outline], tolerance))
  const directions: Point[] = [
    [ux, uy],
    [-uy, ux],
    [-ux, -uy],
    [uy, -ux]
  ]
  return directions.flatMap(([dx, dy]): Distance[] => {
    // Along the direction, and across it.
    const local = ([x, y]: Point): Point => [x * dx + y * dy, -x * dy + y * dx]
    const global = ([a, c]: Point): Point => [a * dx - c * dy, a * dy + c * dx]
    const own = segmentsOf(box.corners.map(local))
    // A Wall running nearly along the direction lies beside the Piece, not before it.
    const walls = segmentsOf(room.footprint.map(local)).filter(
      ([[a1, c1], [a2, c2]]) => Math.abs(c2 - c1) >= Math.abs(a2 - a1)
    )
    const parts = [
      { edges: walls, isUnmeasured: false },
      ...others.map(({ outline, isUnmeasured }) => ({ edges: segmentsOf(outline.map(local)), isUnmeasured }))
    ]
    const cs = own.map(([[, c]]) => c)
    const [low, high] = [Math.min(...cs) + tolerance, Math.max(...cs) - tolerance]
    const candidates = [
      low,
      high,
      (low + high) / 2,
      ...[own, ...parts.map(({ edges }) => edges)].flat(2).flatMap(([, c]) => [c - 0.01, c + 0.01])
    ].filter(c => c >= low && c <= high)
    const found = parts.flatMap(({ edges, isUnmeasured }) =>
      candidates.flatMap(c => {
        const start = Math.max(...crossings(own, c))
        const ends = crossings(edges, c).filter(a => a > start - tolerance - 1)
        return ends.length > 0 ? [{ c, start, end: Math.max(Math.min(...ends), start), isUnmeasured }] : []
      })
    )
    if (found.length === 0) return []
    const least = Math.min(...found.map(({ start, end }) => end - start))
    // Where several places are as near, the one in the middle of them.
    const nearest = found.filter(({ start, end }) => end - start < least + 1)
    const middle = (Math.min(...nearest.map(({ c }) => c)) + Math.max(...nearest.map(({ c }) => c))) / 2
    const best = nearest.toSorted((p, q) => Math.abs(p.c - middle) - Math.abs(q.c - middle))[0]
    // What it touches needs no number.
    return best && best.end - best.start > tolerance
      ? [
          {
            from: global([best.start, best.c]),
            to: global([best.end, best.c]),
            isUnmeasured: isFootprintUnmeasured || best.isUnmeasured
          }
        ]
      : []
  })
}

interface DistanceLinesProps {
  readonly distances: Distance[]
}

export const DistanceLines = ({ distances }: DistanceLinesProps) => (
  <g className="stroke-primary stroke-1">
    {distances.map(({ from: [ax, ay], to: [bx, by] }, i) => (
      <line key={i} x1={ax} y1={-ay} x2={bx} y2={-by} vectorEffect="non-scaling-stroke" />
    ))}
  </g>
)

interface Bounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

interface DistanceNumberProps {
  readonly bounds: Bounds
  readonly distance: Distance
  readonly metreFormat: Intl.NumberFormat
}

/** On its line, which it interrupts; where the line is too short, it starts at the Piece and reaches past the line's end. */
export const DistanceNumber = ({ bounds, distance: { from, to, isUnmeasured }, metreFormat }: DistanceNumberProps) => {
  const length = segmentLength([from, to])
  const angle = (Math.atan2(from[1] - to[1], to[0] - from[0]) * 180) / Math.PI
  const isUpsideDown = angle > 89.5 || angle < -90.5
  const size = metreFormat.format(length / 1000)
  return (
    <span
      className="pointer-events-none absolute flex h-lh min-w-fit justify-center text-xs font-medium whitespace-nowrap tabular-nums"
      style={{
        left: `${((from[0] - bounds.left) / bounds.width) * 100}%`,
        top: `${((bounds.top - from[1]) / bounds.height) * 100}%`,
        width: `${(length / bounds.width) * 100}%`,
        transformOrigin: '0 50%',
        transform: `translateY(-50%) rotate(${angle}deg)`
      }}
    >
      <span
        className="rounded-sm bg-primary px-1 text-primary-foreground"
        style={{ transform: isUpsideDown ? 'rotate(180deg)' : undefined }}
      >
        {isUnmeasured ? m.unmeasuredSize({ size }) : size}
      </span>
    </span>
  )
}

interface PickLinksProps {
  readonly boxes: PieceBox[]
  readonly picked: number | undefined
}

/**
 * Each Piece's outline as a link that picks it, the smallest on top, so a monitor on a desk can be picked, and the picked
 * one at the bottom, so the next click picks what else lies there, or nothing where it lies alone.
 */
export const PickLinks = ({ boxes, picked }: PickLinksProps) => (
  <g>
    {boxes
      .map((box, i) => ({ box, i, area: box.product.width * box.product.depth }))
      .toSorted((a, b) => Number(b.i === picked) - Number(a.i === picked) || b.area - a.area)
      .map(({ box, i }) => (
        <Link
          key={i}
          from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          to="."
          search={previous => ({ ...previous, piece: i === picked ? undefined : String(i + 1) })}
          replace
          aria-label={`${box.product.name} ${i + 1}`}
        >
          <polygon
            points={box.corners.map(svgPoint).join(' ')}
            className={i === picked ? 'fill-primary/15' : 'fill-transparent hover:fill-primary/5'}
          />
        </Link>
      ))}
  </g>
)
