import type { Point } from '@/lib/geometry/index.ts'
import type { PlanBounds } from './-plan-label.tsx'

/** Where the SVG draws a point of the Plan: SVG counts y downward, the Plan upward, so y is negated. */
export const svgPoint = ([x, y]: Point): string => `${x},${-y}`

interface PlanLineProps {
  readonly from: Point
  readonly to: Point
  /** A Wall's line is heavy, any other thin. */
  readonly isHeavy?: boolean
}

/** A line of the Plan, as wide on screen at any scale. */
export const PlanLine = ({ from: [ax, ay], to: [bx, by], isHeavy = false }: PlanLineProps) => (
  <line
    x1={ax}
    y1={-ay}
    x2={bx}
    y2={-by}
    vectorEffect="non-scaling-stroke"
    strokeLinecap="square"
    className={`stroke-foreground ${isHeavy ? 'stroke-3' : 'stroke-1'}`}
  />
)

interface PlanOutlineProps {
  readonly corners: Point[]
  /** The outline of a part above the Plan, such as a roof Window, a Beam or a Piece hanging above the Floor, is dashed. */
  readonly isDashed?: boolean
}

/** A thin outline on the Plan, as wide on screen at any scale. */
export const PlanOutline = ({ corners, isDashed = false }: PlanOutlineProps) => (
  <polygon
    points={corners.map(svgPoint).join(' ')}
    vectorEffect="non-scaling-stroke"
    strokeDasharray={isDashed ? '4 3' : undefined}
    className="fill-none stroke-foreground stroke-1"
  />
)

/** Each full metre between the two, in millimetres. */
const metresBetween = (from: number, to: number): number[] => {
  const first = Math.ceil(from / 1000)
  return Array.from({ length: Math.floor(to / 1000) - first + 1 }, (_, i) => (first + i) * 1000)
}

interface MatLinesProps {
  readonly bounds: PlanBounds
}

/** The mat's lines, 1 m apart along the Home's x and y axes, reaching far enough around the Plan to fill any page. */
export const MatLines = ({ bounds: { left, top, width, height } }: MatLinesProps) => {
  const reach = 5 * Math.max(width, height)
  const [west, east, north, south] = [left - reach, left + width + reach, -top - reach, height - top + reach]
  return (
    <path
      d={[
        ...metresBetween(west, east).map(x => `M${x} ${north}V${south}`),
        ...metresBetween(north, south).map(y => `M${west} ${y}H${east}`)
      ].join('')}
      vectorEffect="non-scaling-stroke"
      className="stroke-mat-lines stroke-1"
    />
  )
}
