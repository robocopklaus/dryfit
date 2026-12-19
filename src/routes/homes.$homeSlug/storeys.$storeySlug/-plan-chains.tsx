/* oxlint-disable -- PROTOTYPE (prototype/group-b): throwaway code, not polished. */
// PROTOTYPE (prototype/group-b): dimension chains outside the outer Walls (variant 3).
import type { Storey, unmeasuredSizesOf } from '@/domain/index.ts'
import { type Point, pointAlong, type Segment, segmentLength, segmentsOf, sharedBorders } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { type PlanBounds, placedAt } from './-plan-labels.tsx'

/** A side of the Plan an outer Wall faces: the axis its chains run along and which way is out. */
interface Side {
  readonly key: 'south' | 'north' | 'east' | 'west'
  readonly outward: Point
}

const sides: Side[] = [
  { key: 'south', outward: [0, -1] },
  { key: 'north', outward: [0, 1] },
  { key: 'east', outward: [1, 0] },
  { key: 'west', outward: [-1, 0] }
]

/** A stretch along a side's axis that a size measures, with whether an Unmeasured part enters it. */
interface Source {
  readonly from: number
  readonly to: number
  readonly isUnmeasured: boolean
}

/** One line of outer Walls facing a side: the outer parts of its edges, and the Openings and Stretches in them. */
interface Facade {
  readonly side: Side
  /** Where the line lies across the side's axis. */
  readonly line: number
  readonly edges: Source[]
  readonly parts: Source[]
}

/** How far the first chain lies outside the Plan, and the chains from each other, on screen. */
const firstGap = 18
const chainGap = 22

interface ChainsProps {
  readonly storey: Storey
  readonly bounds: PlanBounds
  readonly pxPerMm: number
  readonly metreFormat: Intl.NumberFormat
  readonly unmeasuredByRoom: ReturnType<typeof unmeasuredSizesOf>[]
  readonly stretchesByRoom: Segment[][][]
  /**
   * `full` every Facade's chains and the whole side (variant 3); `outline` only the Facades on the outline, one chain
   * each, and the whole side (variant 4); `overall` the whole width below and the whole depth to the right (variant 5).
   */
  readonly mode: ChainMode
}

export type ChainMode = 'full' | 'outline' | 'overall'

/** Subtracts the intervals from [from, to], keeping what is longer than 10 mm. */
const subtract = (from: number, to: number, cuts: [number, number][]): [number, number][] =>
  cuts
    .toSorted((a, b) => a[0] - b[0])
    .reduce<[number, number][]>(
      (pieces, [cutFrom, cutTo]) =>
        pieces.flatMap(([a, b]): [number, number][] =>
          cutTo <= a || cutFrom >= b
            ? [[a, b]]
            : [
                ...(cutFrom - a > 10 ? [[a, cutFrom] as [number, number]] : []),
                ...(b - cutTo > 10 ? [[cutTo, b] as [number, number]] : [])
              ]
        ),
      [[from, to]]
    )

/**
 * The outer Walls' sizes, grouped into Facades, each a line facing a side of the Plan: an edge less the parts it shares
 * with another Room; an edge facing no side is left out.
 */
const facadesOf = ({ storey, unmeasuredByRoom, stretchesByRoom }: ChainsProps): Facade[] => {
  const facades: Facade[] = []
  storey.rooms.forEach((room, roomIndex) => {
    const shared = storey.rooms.flatMap(other =>
      other === room ? [] : sharedBorders(room.footprint, other.footprint, 10)
    )
    segmentsOf(room.footprint).forEach((edge, i) => {
      const length = segmentLength(edge)
      const [[ax, ay], [bx, by]] = edge
      const direction: Point = [(bx - ax) / length, (by - ay) / length]
      const outward: Point = [direction[1], -direction[0]]
      const side = sides.find(({ outward: [ox, oy] }) => ox * outward[0] + oy * outward[1] > 0.999)
      if (!side) return
      const t = ([x, y]: Point) => (x - ax) * direction[0] + (y - ay) * direction[1]
      const off = ([x, y]: Point) => Math.abs((x - ax) * outward[0] + (y - ay) * outward[1])
      const cuts = shared
        .filter(([c, d]) => off(c) < 10 && off(d) < 10)
        .map(([c, d]): [number, number] => [Math.min(t(c), t(d)), Math.max(t(c), t(d))])
      const pieces = subtract(0, length, cuts)
      if (pieces.length === 0) return
      const along = ([x, y]: Point) => (side.outward[0] === 0 ? x : y)
      const line = side.outward[0] === 0 ? ay : ax
      let facade = facades.find(other => other.side === side && Math.abs(other.line - line) < 10)
      if (!facade) {
        facade = { side, line, edges: [], parts: [] }
        facades.push(facade)
      }
      const interval = (fromT: number, toT: number, isUnmeasured: boolean): Source => {
        const [a, b] = [along(pointAlong(edge, fromT)), along(pointAlong(edge, toT))]
        return { from: Math.min(a, b), to: Math.max(a, b), isUnmeasured }
      }
      const isWithin = (fromT: number, toT: number) => pieces.some(([a, b]) => fromT >= a - 1 && toT <= b + 1)
      const unmeasured = unmeasuredByRoom[roomIndex]
      for (const [a, b] of pieces) facade.edges.push(interval(a, b, unmeasured?.isEdgeLengthUnmeasured ?? false))
      room.openings.forEach((opening, j) => {
        if ('edge' in opening && opening.edge === i && isWithin(opening.offset, opening.offset + opening.width))
          facade.parts.push(
            interval(opening.offset, opening.offset + opening.width, unmeasured?.isOpeningWidthUnmeasured[j] ?? false)
          )
      })
      ;(stretchesByRoom[roomIndex]?.[i] ?? []).forEach(([c, d], j) => {
        if (isWithin(Math.min(t(c), t(d)), Math.max(t(c), t(d))))
          facade.parts.push(interval(t(c), t(d), unmeasured?.isStretchLengthUnmeasured[i]?.[j] ?? false))
      })
    })
  })
  return facades
}

const uniqueSorted = (values: number[]): number[] =>
  values.toSorted((a, b) => a - b).filter((value, i, all) => i === 0 || value - (all[i - 1] ?? 0) > 1)

/** The smallest size that spans the chain's segment decides its ≈. */
const isSegmentUnmeasured = (from: number, to: number, sources: Source[]): boolean =>
  sources
    .filter(source => source.from <= from + 1 && source.to >= to - 1)
    .toSorted((a, b) => a.to - a.from - (b.to - b.from))[0]?.isUnmeasured ?? false

/** A chain: its points along the side's axis, where it lies across it, and the sizes that decide its ≈. */
interface Chain {
  readonly key: string
  readonly side: Side
  readonly points: number[]
  /** Across the side's axis, in millimetres, before the offset on screen. */
  readonly line: number
  readonly level: number
  readonly sources: Source[]
}

/**
 * Each Facade's chains, nearest first: its Openings and the Wall between them, then each Room's outer Wall, the first
 * left out where it would repeat the second; then, for each side, one chain of the whole side outside the Plan's
 * outline, beyond the chains of the Facades on that outline.
 */
const chainsOf = (props: ChainsProps): Chain[] => {
  const facades = facadesOf(props)
  const footprints = props.storey.rooms.flatMap(({ footprint }) => footprint)
  const extreme = (side: Side) => {
    const values = footprints.map(([x, y]) => side.outward[0] * x + side.outward[1] * y)
    return Math.max(...values) * (side.outward[0] + side.outward[1])
  }
  // A Facade breaks into runs where another Room, such as a Balcony, covers its line: no chain spans the gap.
  const runsOf = (edges: Source[]): [number, number][] =>
    edges
      .toSorted((a, b) => a.from - b.from)
      .reduce<[number, number][]>((runs, { from, to }) => {
        const last = runs.at(-1)
        if (last && from <= last[1] + 10) last[1] = Math.max(last[1], to)
        else runs.push([from, to])
        return runs
      }, [])
  const { mode } = props
  const chains: Chain[] = (
    mode === 'overall'
      ? []
      : mode === 'outline'
        ? facades.filter(f => Math.abs(f.line - extreme(f.side)) < 10)
        : facades
  ).flatMap(({ side, line, edges, parts }) =>
    runsOf(edges).flatMap(([runFrom, runTo]) => {
      const isIn = ({ from, to }: Source) => from >= runFrom - 1 && to <= runTo + 1
      const runEdges = edges.filter(isIn)
      const runParts = parts.filter(isIn)
      const corners = uniqueSorted(runEdges.flatMap(({ from, to }) => [from, to]))
      const breaks = uniqueSorted([...corners, ...runParts.flatMap(({ from, to }) => [from, to])])
      const sources = [...runParts, ...runEdges]
      return [...(mode === 'full' && breaks.length > corners.length ? [breaks] : []), corners].map((points, level) => ({
        key: `${side.key}-${line}-${runFrom}-${level}`,
        side,
        points,
        line,
        level,
        sources
      }))
    })
  )
  for (const side of mode === 'overall' ? sides.filter(({ key }) => key === 'south' || key === 'east') : sides) {
    const ofSide = facades.filter(facade => facade.side === side)
    if (ofSide.length === 0) continue
    const outline = extreme(side)
    const points = uniqueSorted(ofSide.flatMap(({ edges }) => edges.flatMap(({ from, to }) => [from, to])))
    const overall = [points[0] ?? 0, points.at(-1) ?? 0]
    const onOutline = chains.filter(chain => chain.side === side && Math.abs(chain.line - outline) < 10)
    // One Facade whose Rooms' chain is one Wall long already gives the whole side.
    if (mode !== 'overall' && ofSide.length === 1 && onOutline.at(-1)?.points.length === 2) continue
    chains.push({
      key: `${side.key}-overall`,
      side,
      points: overall,
      line: outline,
      level: Math.max(-1, ...onOutline.map(({ level }) => level)) + 1,
      sources: ofSide.flatMap(({ edges }) => edges)
    })
  }
  return chains
}

/** Where a chain's point lies: on its line, `offset` outside it. */
const chainPoint = ({ side, line }: Chain, offset: number, along: number): Point => {
  const across = line + (side.outward[0] + side.outward[1]) * offset
  return side.outward[0] === 0 ? [along, across] : [across, along]
}

/** The chains' lines and ticks, drawn in the Plan's SVG. */
export const ChainLines = (props: ChainsProps) => {
  const { pxPerMm } = props
  if (!pxPerMm) return null
  const tick = 3.5 / pxPerMm
  return chainsOf(props).map(chain => {
    const offset = (firstGap + chain.level * chainGap) / pxPerMm
    const at = (along: number): Point => chainPoint(chain, offset, along)
    const [from, to] = [at(chain.points[0] ?? 0), at(chain.points.at(-1) ?? 0)]
    return (
      <g key={chain.key}>
        <line
          x1={from[0]}
          y1={-from[1]}
          x2={to[0]}
          y2={-to[1]}
          vectorEffect="non-scaling-stroke"
          className="plan-dim"
        />
        {chain.points.map(along => {
          const [x, y] = at(along)
          return (
            <line
              key={along}
              x1={x - tick}
              y1={-y + tick}
              x2={x + tick}
              y2={-y - tick}
              vectorEffect="non-scaling-stroke"
              className="plan-dim"
              strokeWidth={1.5}
            />
          )
        })}
      </g>
    )
  })
}

/** The chains' lengths, laid over the Plan above each chain's line, hidden where one does not fit its segment. */
export const ChainLabels = (props: ChainsProps) => {
  const { bounds, pxPerMm, metreFormat } = props
  if (!pxPerMm) return null
  return chainsOf(props).flatMap(chain => {
    const offset = (firstGap + chain.level * chainGap) / pxPerMm
    const isVertical = chain.side.key === 'east' || chain.side.key === 'west'
    return chain.points.slice(1).map((to, i) => {
      const from = chain.points[i] ?? 0
      const size = metreFormat.format((to - from) / 1000)
      const isUnmeasured = isSegmentUnmeasured(from, to, chain.sources)
      return (
        <span
          key={`${chain.key}-${from}`}
          aria-hidden
          className="plan-label pointer-events-none absolute flex h-lh flex-wrap justify-center overflow-hidden text-[0.7rem] tabular-nums before:h-full before:content-['']"
          style={{
            ...placedAt(bounds, chainPoint(chain, offset, (from + to) / 2)),
            width: `${(to - from) * pxPerMm}px`,
            transform: `translate(-50%, -50%) rotate(${isVertical ? -90 : 0}deg) translateY(-0.55lh)`
          }}
        >
          <span>{isUnmeasured ? m.unmeasuredSize({ size }) : size}</span>
        </span>
      )
    })
  })
}
