import type { CSSProperties } from 'react'

/** How long a segment is from hinge to hinge, how far it reaches past each, and how thick its outline is. */
const [segmentLength, lap, outline] = [100, 16, 4]
/** How many segments lie on each side of the middle one. */
const segmentsBeside = 4

interface TurningStyle extends CSSProperties {
  /** The angle a part has when the ruler is folded; at 0° the ruler is straight. */
  readonly '--folded': string
}

/** Turns a part between its two angles, or, where a person asks for reduced motion, holds it halfway. */
const turning = 'rotate-[calc(var(--folded)/2)] motion-safe:animate-unfold'

interface SegmentProps {
  /** Where its middle lies along the ruler. */
  readonly x: number
}

/** One segment with the hinges at its ends and a tick in its middle; its other ticks would blur at this size. */
const Segment = ({ x }: SegmentProps) => (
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
    <path d={`M0 ${lap}v${-lap * 0.8}`} strokeWidth={outline} className="stroke-ruler-print" />
    {[-1, 1].map(end => (
      <circle key={end} cx={(end * segmentLength) / 2} r={5} className="fill-ruler-hinge" />
    ))}
  </g>
)

interface ArmProps {
  /** On which side of the middle segment it lies. */
  readonly side: -1 | 1
  /** How many segments away from the middle one it starts. */
  readonly index?: number
}

/** The segments of one side from the index on, each turning at the hinge it shares with the one before it. */
const Arm = ({ side, index = 1 }: ArmProps) => {
  // Every other segment lies under its neighbours, and turns the other way.
  const isUnder = index % 2 === 1
  const segment = <Segment x={(side * segmentLength) / 2} />
  // From the hinge before it, or for the first from the middle of the middle segment.
  const hinge = side * (index === 1 ? segmentLength / 2 : segmentLength)
  const style: TurningStyle = { '--folded': isUnder ? '-180deg' : '180deg', translate: `${hinge}px` }
  return (
    <g className={turning} style={style}>
      {isUnder && segment}
      {index < segmentsBeside && <Arm side={side} index={index + 1} />}
      {!isUnder && segment}
    </g>
  )
}

/**
 * A small folding ruler that unfolds and folds up again on CSS alone, so it moves in the page the server renders before
 * any script runs. It grows from its middle segment, about which it is the same on both sides, so it stays centred however
 * far it is unfolded.
 */
export const FoldingRuler = () => {
  const width = (2 * segmentsBeside + 1) * segmentLength + 2 * lap + outline
  const height = segmentLength + 2 * lap + outline
  // The whole ruler turns by half of what its hinges do, so it unfolds level.
  const style: TurningStyle = { '--folded': '90deg' }
  return (
    <svg
      viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
      className="w-[min(20rem,100%-2rem)] animate-appear-late"
      aria-hidden
    >
      <g className={turning} style={style}>
        <Arm side={-1} />
        <Arm side={1} />
        <Segment x={0} />
      </g>
    </svg>
  )
}
