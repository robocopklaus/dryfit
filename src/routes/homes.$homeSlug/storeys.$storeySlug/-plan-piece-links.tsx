import { Link } from '@tanstack/react-router'
import type { PieceBox } from '@/domain/index.ts'
import type { Point } from '@/lib/geometry/index.ts'
import { PieceLink } from './-piece-link.tsx'
import { numberedPieceOf } from './-piece-text.ts'
import { svgPoint } from './-plan-line.tsx'

interface PlanPieceLinksProps {
  readonly viewBox: string
  readonly footprint: Point[]
  /** The boxes of the Furnishing's Pieces. */
  readonly boxes: PieceBox[]
  /** The one of the boxes whose Piece is picked. */
  readonly picked: PieceBox | undefined
}

/**
 * Laid over a Room's Plan, each Piece's outline as a link that picks it, named by its Product and its number counted
 * from 1, or that unpicks the one picked. A drawing of its own, as the Plan's is an image, whose parts assistive
 * technology does not reach.
 */
export const PlanPieceLinks = ({ viewBox, footprint, boxes, picked }: PlanPieceLinksProps) => {
  const links = boxes
    .map(box => ({
      name: numberedPieceOf(box.product.name, box.piece),
      corners: box.corners,
      area: box.product.width * box.product.depth,
      piece: box.piece,
      isPicked: box === picked
    }))
    // The smallest on top, such as a monitor on its desk, and the picked one at the bottom, so the next click picks what
    // else lies there.
    .toSorted((a, b) => Number(b.isPicked) - Number(a.isPicked) || b.area - a.area)
  return (
    <svg viewBox={viewBox} className="absolute inset-0 size-full overflow-visible">
      {picked && (
        // The free Floor unpicks the Piece too, for the pointer alone: the keyboard has the Piece's own link.
        <Link
          from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          to="."
          search={previous => ({ ...previous, piece: undefined })}
          replace
          aria-hidden
          tabIndex={-1}
        >
          <polygon points={footprint.map(svgPoint).join(' ')} className="fill-transparent" />
        </Link>
      )}
      {links.map(({ name, corners, piece, isPicked }) => (
        <PieceLink key={piece} piece={piece} isPicked={isPicked} label={name} className="group outline-none">
          <polygon
            points={corners.map(svgPoint).join(' ')}
            vectorEffect="non-scaling-stroke"
            className={`fill-transparent group-focus-visible:stroke-ring group-focus-visible:stroke-3 ${isPicked ? '' : 'hover:fill-foreground/10'}`}
          />
        </PieceLink>
      ))}
    </svg>
  )
}
