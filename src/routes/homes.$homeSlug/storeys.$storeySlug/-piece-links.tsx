import { Link } from '@tanstack/react-router'
import type { PieceBox } from '@/domain/index.ts'
import type { Point } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { svgPoint } from './-plan-line.tsx'

interface PieceLinksProps {
  readonly viewBox: string
  readonly footprint: Point[]
  /** The boxes of all the Furnishing's Pieces, in their order. */
  readonly boxes: PieceBox[]
  /** The index of the Piece picked. */
  readonly picked: number | undefined
}

/**
 * Laid over a Room's Plan, each Piece's outline as a link that picks it, named by its Product and its number counted
 * from 1, or that unpicks the one picked. A drawing of its own, as the Plan's is an image, whose parts assistive
 * technology does not reach.
 */
export const PieceLinks = ({ viewBox, footprint, boxes, picked }: PieceLinksProps) => {
  const numberFormat = new Intl.NumberFormat(getLocale())
  const links = boxes
    .map(({ product, corners }, i) => ({
      name: m.numberedPiece({ product: product.name, number: numberFormat.format(i + 1) }),
      corners,
      area: product.width * product.depth,
      piece: String(i + 1),
      isPicked: i === picked
    }))
    // The smallest on top, such as a monitor on its desk, and the picked one at the bottom, so the next click picks what
    // else lies there.
    .toSorted((a, b) => Number(b.isPicked) - Number(a.isPicked) || b.area - a.area)
  return (
    <svg viewBox={viewBox} className="absolute inset-0 size-full overflow-visible">
      {picked !== undefined && (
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
        <Link
          key={piece}
          from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          to="."
          search={previous => ({ ...previous, piece: isPicked ? undefined : piece })}
          replace
          activeOptions={{ exact: true }}
          aria-label={name}
          aria-current={isPicked}
          className="group outline-none"
        >
          <polygon
            points={corners.map(svgPoint).join(' ')}
            vectorEffect="non-scaling-stroke"
            className={`group-focus-visible:stroke-ring group-focus-visible:stroke-3 ${isPicked ? 'fill-foreground/15' : 'fill-transparent hover:fill-foreground/5'}`}
          />
        </Link>
      ))}
    </svg>
  )
}
