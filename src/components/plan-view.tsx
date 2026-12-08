import { Link } from '@tanstack/react-router'
import polylabel from 'polylabel'
import type { Storey } from '@/domain/index.ts'
import { segmentsOf } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'

interface PlanViewProps {
  readonly homeId: string
  /** A Storey with at least one Room. */
  readonly storey: Storey
}

/** How close, in millimetres, a Room's name comes to the point of its Footprint farthest from its edges. */
const labelPrecision = 10

/**
 * The Storey's Plan: the Footprints of its Rooms in place, seen from above, each Wall a heavy line and each Open edge a
 * thin one, both as wide on screen at any scale. Each Room's name links to its page, keeps its size on screen like the
 * lettering on a plan, and sits at the point of its Footprint farthest from its edges, so inside even an L-shaped Room.
 * The Plan fits the space beside or below the page's heading.
 */
export const PlanView = ({ homeId, storey }: PlanViewProps) => {
  const corners = storey.rooms.flatMap(({ footprint }) => footprint)
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const left = Math.min(...xs)
  const top = Math.max(...ys)
  const width = Math.max(...xs) - left
  const height = top - Math.min(...ys)
  return (
    <div className="min-h-0 min-w-0 flex-1 self-stretch p-4">
      <div className="[container-type:size] flex size-full items-center justify-center">
        {/* As wide as the space allows at the Plan's proportions, so the names laid over it by percentage land where
            the SVG draws their Rooms. */}
        <div
          className="relative"
          style={{ width: `min(100cqw, 100cqh * ${width / height})`, aspectRatio: `${width} / ${height}` }}
        >
          {/* SVG counts y downward, the Plan upward, so y is negated to show the Storey from above, not mirrored. */}
          <svg
            viewBox={`${left} ${-top} ${width} ${height}`}
            className="size-full overflow-visible"
            role="img"
            aria-label={m.plan()}
          >
            {storey.rooms.map(room => (
              <g key={room.id}>
                <polygon points={room.footprint.map(([x, y]) => `${x},${-y}`).join(' ')} className="fill-muted" />
                {segmentsOf(room.footprint).map(([[ax, ay], [bx, by]], i) => (
                  <line
                    key={i}
                    x1={ax}
                    y1={-ay}
                    x2={bx}
                    y2={-by}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="square"
                    className={
                      room.edges[i]?.kind === 'open' ? 'stroke-foreground stroke-1' : 'stroke-foreground stroke-3'
                    }
                  />
                ))}
              </g>
            ))}
          </svg>
          {storey.rooms.map(room => {
            const [x, y] = polylabel([room.footprint], labelPrecision)
            return (
              <Link
                key={room.id}
                to="/homes/$homeId/storeys/$storeyId/rooms/$roomId"
                params={{ homeId, storeyId: storey.id, roomId: room.id }}
                className="absolute -translate-x-1/2 -translate-y-1/2 text-sm font-medium whitespace-nowrap underline underline-offset-4"
                style={{ left: `${((x - left) / width) * 100}%`, top: `${((top - y) / height) * 100}%` }}
              >
                {room.name}
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
