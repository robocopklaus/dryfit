import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useSidebar } from '@/components/ui/sidebar-provider.tsx'

interface PieceLinkProps {
  /** The Piece's index among its Furnishing's. */
  readonly piece: number
  readonly isPicked: boolean
  /** Names the link where its text does not. */
  readonly label?: string | undefined
  readonly className: string
  readonly children: ReactNode
}

/** A link on a Room's page that picks the Piece, or unpicks it where it is the one picked, which marks it as current. */
export const PieceLink = ({ piece, isPicked, label, className, children }: PieceLinkProps) => {
  const { setOpenMobile } = useSidebar('right')
  return (
    <Link
      from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
      to="."
      search={previous => ({ ...previous, piece: isPicked ? undefined : String(piece + 1) })}
      replace
      // Otherwise the router marks the link that unpicks as the current page.
      activeOptions={{ exact: true }}
      aria-label={label}
      aria-current={isPicked}
      // On a narrow screen the page's details lie in a sheet over the view.
      onClick={() => setOpenMobile(false)}
      className={className}
    >
      {children}
    </Link>
  )
}
