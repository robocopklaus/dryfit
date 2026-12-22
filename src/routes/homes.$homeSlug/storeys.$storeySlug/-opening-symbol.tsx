import { counterpartOf, leavesFromAbove, type LeafFromAbove, type Opening, type Room } from '@/domain/index.ts'
import { fromFrameOf, inFrameOf, pointAlong, segmentLength, segmentsOf } from '@/lib/geometry/index.ts'
import { PlanLine, PlanOutline, svgPoint } from './-plan-line.tsx'

/**
 * A hinged Door's Leaf standing open, with a quarter arc from its open end to its closed end. The arc turns
 * counterclockwise in the Plan where it turns clockwise on screen, as y is negated: SVG's sweep flag 1.
 */
const LeafSymbol = ({ hinge, open, closed }: LeafFromAbove) => {
  const [[hx, hy], [ox, oy], [cx, cy]] = [hinge, open, closed]
  const radius = segmentLength([hinge, open])
  const sweep = (ox - hx) * (cy - hy) - (oy - hy) * (cx - hx) > 0 ? 1 : 0
  return (
    <>
      <PlanLine from={hinge} to={open} />
      <path
        d={`M ${svgPoint(open)} A ${radius} ${radius} 0 0 ${sweep} ${svgPoint(closed)}`}
        vectorEffect="non-scaling-stroke"
        className="fill-none stroke-foreground stroke-1"
      />
    </>
  )
}

/** How far apart a Window's two lines lie, and how far inside its Room a sliding Door's Leaf, in millimetres. */
const symbolDepth = 100
/** How far a sliding Door's Leaf overhangs its break at each side, in millimetres. */
const leafOverhang = 50

interface OpeningSymbolProps {
  /** The Rooms the Plan shows. */
  readonly rooms: Room[]
  readonly room: Room
  readonly opening: Opening
}

/**
 * The symbol of an Opening of the Room, drawn once for a pair. A roof Window shows its outline in thin dashes, and a
 * Passage nothing but its break. A hinged Door's Leaves stand open on its own Wall line, drawn by the copy whose
 * Leaves swing into its own Room. A Window shows two thin lines and a sliding Door's Leaf one, overhanging its break: of a
 * pair midway between the two Wall lines, drawn by the copy in the Room listed first; otherwise a Window's on its Wall
 * line and a sliding Door's Leaf inside its Room. An Opening whose counterpart's Room the Plan does not show is drawn as
 * one without a counterpart.
 */
export const OpeningSymbol = ({ rooms, room, opening }: OpeningSymbolProps) => {
  if ('face' in opening) return <PlanOutline corners={opening.corners} isDashed />
  const wall = segmentsOf(room.footprint)[opening.edge]
  if (!wall || opening.kind === 'passage') return null
  const counterpart = counterpartOf(rooms, room, opening)
  if (opening.kind === 'door' && opening.leaf.kind !== 'sliding')
    return counterpart && opening.leaf.swing === 'out'
      ? null
      : leavesFromAbove(room, opening).map(leaf => <LeafSymbol key={leaf.hinge.join()} {...leaf} />)
  if (counterpart && rooms.indexOf(counterpart.room) < rooms.indexOf(room)) return null
  const { offset, width } = opening
  // Halfway to the counterpart, measured at its middle, out of the Room.
  const midway =
    counterpart &&
    inFrameOf(wall)(pointAlong(counterpart.wall, counterpart.opening.offset + counterpart.opening.width / 2))[1] / 2
  const toPlan = fromFrameOf(wall)
  const lineAt = (across: number, overhang = 0) => (
    <PlanLine from={toPlan([offset - overhang, across])} to={toPlan([offset + width + overhang, across])} />
  )
  if (opening.kind === 'window')
    return (
      <>
        {lineAt((midway ?? 0) - symbolDepth / 2)}
        {lineAt((midway ?? 0) + symbolDepth / 2)}
      </>
    )
  return lineAt(midway ?? -symbolDepth, leafOverhang)
}
