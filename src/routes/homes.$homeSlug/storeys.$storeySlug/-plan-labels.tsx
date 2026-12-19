/* oxlint-disable -- PROTOTYPE (prototype/group-b): throwaway code, not polished. */
// PROTOTYPE (prototype/group-b): the Plan's lengths inside the Rooms, with collision rules (variants 1 and 2).
import { type CSSProperties, type RefObject, useLayoutEffect } from 'react'
import { type Point, pointAlong, type Segment, segmentLength } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'

/** The part of the Plan the page shows, in millimetres: its top left corner, its width and its height. */
export interface PlanBounds {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Where an element laid over the Plan lies so its middle lands on a point of the Plan, as CSS. */
export const placedAt = ({ left, top, width, height }: PlanBounds, [x, y]: Point): CSSProperties => ({
  left: `${((x - left) / width) * 100}%`,
  top: `${((top - y) / height) * 100}%`
})

/** How far the middle of an edge's length lies inside its Room on screen, clear of a Wall's heavy line. */
const lengthInset = '0.75rem'

/**
 * What a label is to the collision rules: `part` an Opening's width or a Stretch, naming the edge it breaks; `whole` the
 * whole length of an edge that Openings break, shown only where one of its parts is dropped; `edge` an unbroken edge's
 * length; `fixture` a Fixture's edge.
 */
export type LabelRole =
  { kind: 'part'; edge: string } | { kind: 'whole'; edge: string } | { kind: 'edge' } | { kind: 'fixture' }

const priorities: Record<LabelRole['kind'], number> = { part: 1, edge: 1, whole: 2, fixture: 3 }

interface LengthProps {
  readonly bounds: PlanBounds
  /** A segment with its Room to its left. */
  readonly segment: Segment
  readonly role: LabelRole
  /** Formats metres to the centimetre in the page's locale. */
  readonly metreFormat: Intl.NumberFormat
  readonly isUnmeasured?: boolean | undefined
}

/**
 * A segment's length in metres, midway along it and parallel to it, inside its Room, after ≈ where it is Unmeasured.
 * Its box is as long as the segment on screen, and a length too long for it wraps onto a second line its box cuts off.
 * The collision rules move it further inside by `--shift` lines, or hide it.
 */
export const Length = ({ bounds, segment, role, metreFormat, isUnmeasured }: LengthProps) => {
  const length = segmentLength(segment)
  const size = metreFormat.format(length / 1000)
  const [[ax, ay], [bx, by]] = segment
  const angle = (Math.atan2(ay - by, bx - ax) * 180) / Math.PI
  const isReversed = angle >= 90 || angle < -90
  const readingAngle = isReversed ? angle - Math.sign(angle) * 180 : angle
  return (
    <span
      aria-hidden
      data-label={role.kind}
      data-edge={'edge' in role ? role.edge : undefined}
      data-priority={priorities[role.kind]}
      className="plan-label pointer-events-none absolute flex h-lh flex-wrap justify-center overflow-hidden text-xs tabular-nums before:h-full before:content-['']"
      style={{
        ...placedAt(bounds, pointAlong(segment, length / 2)),
        width: `${(length / bounds.width) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${readingAngle}deg) translateY(calc(${isReversed ? 1 : -1} * (${lengthInset} + var(--shift, 0) * 1lh)))`
      }}
    >
      <span className="plan-knockout">{isUnmeasured ? m.unmeasuredSize({ size }) : size}</span>
    </span>
  )
}

/** Whether the point lies inside the polygon, by counting crossings of a ray. */
export const isInsidePolygon = ([x, y]: Point, polygon: Point[]): boolean => {
  let isIn = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i]!
    const [bx, by] = polygon[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isIn = !isIn
  }
  return isIn
}

const overlaps = (a: DOMRect, b: DOMRect, gap = 2): boolean =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap

/**
 * The collision rules, run on the labels laid over the Plan after each render and resize: the Room names stay where they
 * are; then, by priority, each length tries its place and up to two lines further inside, and is dropped where all
 * three cover a label already placed. A whole length of an edge that Openings break shows only where one of the
 * edge's parts was dropped.
 */
export const useLabelCollisions = (frame: RefObject<HTMLElement | null>, isActive: boolean) => {
  useLayoutEffect(() => {
    const container = frame.current
    if (!container || !isActive) return
    const solve = () => {
      const labels = [...container.querySelectorAll<HTMLElement>('[data-label]')]
      for (const label of labels) {
        label.style.removeProperty('--shift')
        label.style.visibility = ''
      }
      const placed = [...container.querySelectorAll<HTMLElement>('[data-name]')].map(name =>
        name.getBoundingClientRect()
      )
      const droppedEdges = new Set<string>()
      const byPriority = labels.toSorted((a, b) => Number(a.dataset.priority) - Number(b.dataset.priority))
      for (const label of byPriority) {
        const text = label.firstElementChild as HTMLElement | null
        if (!text) continue
        if (label.dataset.label === 'whole' && !droppedEdges.has(label.dataset.edge ?? '')) {
          label.style.visibility = 'hidden'
          continue
        }
        let isPlaced = false
        // A whole length starts a line further in than its parts, so it does not read as one more of them.
        for (const shift of label.dataset.label === 'whole' ? [1, 2] : [0, 1, 2]) {
          label.style.setProperty('--shift', String(shift))
          // Too long for its segment: it wrapped out of sight.
          if (text.offsetTop > 0) break
          const rect = text.getBoundingClientRect()
          if (!placed.some(other => overlaps(other, rect))) {
            placed.push(rect)
            isPlaced = true
            break
          }
        }
        if (!isPlaced) {
          label.style.visibility = 'hidden'
          if (label.dataset.label === 'part') droppedEdges.add(label.dataset.edge ?? '')
        }
      }
    }
    solve()
    const observer = new ResizeObserver(solve)
    observer.observe(container)
    return () => observer.disconnect()
  })
}
