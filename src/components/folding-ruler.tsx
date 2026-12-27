import type { CSSProperties } from 'react'
import { hingesOf, type RulerFigureName, rulerFigures } from './ruler-figures.ts'

/** How long a segment is from hinge to hinge, how far it reaches past each, and how thick its outline is. */
const [segmentLength, lap, outline] = [100, 16, 4]
/** The index of the middle segment, from which the ruler is drawn to both sides. */
const middle = 4

interface TurningStyle extends CSSProperties {
  /** The angle a part has when the ruler is folded; at 0° the ruler is straight. */
  readonly '--folded': string
}

/** Turns a part between its two angles, or, where a person asks for reduced motion, holds it halfway. */
const unfolding = 'rotate-[calc(var(--folded)/2)] motion-safe:animate-unfold'

interface RulerProps {
  /** The direction of each segment when the ruler is folded, in degrees clockwise from the right. */
  readonly directions: readonly number[]
  /** Whether it unfolds and folds up again, as a small one does, on which all ticks but the middle one would blur. */
  readonly isUnfolding?: boolean
}

interface SegmentProps extends Pick<RulerProps, 'isUnfolding'> {
  /** Where its middle lies along the ruler. */
  readonly x: number
}

/** One segment with the hinges at its ends and its ticks. */
const Segment = ({ x, isUnfolding }: SegmentProps) => (
  <g transform={`translate(${x})`}>
    <rect
      x={-segmentLength / 2 - lap}
      y={-lap}
      width={segmentLength + 2 * lap}
      height={2 * lap}
      rx={lap}
      strokeWidth={outline}
      className="fill-ruler stroke-ruler-print"
    />
    {!isUnfolding && (
      <path
        d={[-40, -30, -20, -10, 10, 20, 30, 40].map(tick => `M${tick} ${lap}v${-lap / 2}`).join('')}
        strokeWidth={outline / 2}
        className="stroke-ruler-print"
      />
    )}
    <path
      d={`M0 ${lap}v${-lap * 0.8}`}
      strokeWidth={isUnfolding ? outline : outline / 2}
      className="stroke-ruler-print"
    />
    {[-1, 1].map(end => (
      <circle key={end} cx={(end * segmentLength) / 2} r={5} className="fill-ruler-hinge" />
    ))}
  </g>
)

interface ArmProps extends RulerProps {
  /** On which side of the middle segment it lies. */
  readonly side: -1 | 1
  /** How many segments away from the middle one it starts. */
  readonly index?: number
}

/** The segments of one side from the index on, each turning at the hinge it shares with the one before it. */
const Arm = ({ side, index = 1, directions, isUnfolding }: ArmProps) => {
  const [before = 0, direction = 0, next] = [index - 1, index, index + 1].map(i => directions[middle + side * i])
  // Every other segment lies under its neighbours.
  const isUnder = index % 2 === 1
  const segment = <Segment x={(side * segmentLength) / 2} isUnfolding={isUnfolding} />
  // From the hinge before it, or for the first from the middle of the middle segment.
  const hinge = side * (index === 1 ? segmentLength / 2 : segmentLength)
  const style: TurningStyle = { '--folded': `${direction - before}deg`, translate: `${hinge}px` }
  return (
    <g className={isUnfolding ? unfolding : 'rotate-(--folded)'} style={style}>
      {isUnder && segment}
      {next !== undefined && <Arm side={side} index={index + 1} directions={directions} isUnfolding={isUnfolding} />}
      {!isUnder && segment}
    </g>
  )
}

/** The ruler's nine segments, the middle of the middle one at the origin. */
const Ruler = ({ directions, isUnfolding }: RulerProps) => {
  const style: TurningStyle = { '--folded': `${directions[middle]}deg` }
  return (
    <g className={isUnfolding ? unfolding : 'rotate-(--folded)'} style={style}>
      <Arm side={-1} directions={directions} isUnfolding={isUnfolding} />
      <Arm side={1} directions={directions} isUnfolding={isUnfolding} />
      <Segment x={0} isUnfolding={isUnfolding} />
    </g>
  )
}

/**
 * A small folding ruler that unfolds and folds up again on CSS alone, so it moves in the page the server renders before
 * any script runs. Its segments turn the same on both sides of the middle one, so it stays centred however far it is
 * unfolded, and the middle one by half of what its hinges do, so it unfolds level.
 */
export const UnfoldingRuler = () => {
  const width = 9 * segmentLength + 2 * lap + outline
  const height = segmentLength + 2 * lap + outline
  return (
    <svg
      viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
      className="w-[min(20rem,100%-2rem)] animate-appear-late"
      aria-hidden
    >
      <Ruler directions={[90, -90, 90, -90, 90, -90, 90, -90, 90]} isUnfolding />
    </svg>
  )
}

interface RulerFigureProps {
  readonly figure: RulerFigureName
}

/** The folding ruler folded into a figure, its segments as long in each, for a page whose message says what it shows. */
export const RulerFigure = ({ figure }: RulerFigureProps) => {
  const directions = rulerFigures[figure]
  const hinges = hingesOf(directions)
  const [start = { x: 0, y: 0 }, end = start] = hinges.slice(middle)
  const reach = lap + outline / 2
  const boundsOf = (axis: 'x' | 'y') => {
    // From the middle of the middle segment, where `Ruler` has its origin.
    const along = hinges.map(hinge => (hinge[axis] - (start[axis] + end[axis]) / 2) * segmentLength)
    const from = Math.min(...along) - reach
    return { from, size: Math.max(...along) + reach - from }
  }
  const [x, y] = [boundsOf('x'), boundsOf('y')]
  return (
    <svg
      viewBox={`${x.from} ${y.from} ${x.size} ${y.size}`}
      className="max-w-full"
      style={{ width: `${(x.size / segmentLength) * 3.5}rem` }}
      aria-hidden
    >
      <Ruler directions={directions} />
    </svg>
  )
}
