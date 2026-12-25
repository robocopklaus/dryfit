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

/** A thin outline on the Plan, or a heavy one for a Piece that does not fit, as wide on screen at any scale. */
export const PlanOutline = ({ corners, isDashed = false }: PlanOutlineProps) => (
  <polygon
    points={corners.map(svgPoint).join(' ')}
    vectorEffect="non-scaling-stroke"
    strokeDasharray={isDashed ? '4 3' : undefined}
    className="fill-none stroke-foreground stroke-1"
  />
)

/** Each full metre between the two, in millimetres. */
const metresFrom = (from: number, to: number) =>
  Array.from({ length: Math.ceil((to - from) / 1000) }, (_, i) => (Math.ceil(from / 1000) + i) * 1000)

/** The mat's lines, each 1 m of the Home's frame, far enough around the Plan to fill any page. */
export const gridOf = ({ left, top, width, height }: PlanBounds): string => {
  const reach = 5 * Math.max(width, height)
  return [
    ...metresFrom(left - reach, left + width + reach).map(x => `M${x} ${-top - reach}V${height - top + reach}`),
    ...metresFrom(-top - reach, height - top + reach).map(y => `M${left - reach} ${y}H${left + width + reach}`)
  ].join('')
}
