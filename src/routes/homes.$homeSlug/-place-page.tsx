import type { ReactNode } from 'react'
import { Separator } from '@/components/ui/separator.tsx'

interface PlacePageProps {
  readonly heading: string
  /** Shows where the page sits, above its heading. */
  readonly breadcrumb: ReactNode
  /** Shown under the heading. */
  readonly children?: ReactNode
  /**
   * The place itself, such as a Room in 3D: it fills the space beside the heading on wide screens and below it on narrow
   * ones, or, positioned absolutely, the whole page behind it above what `below` shows.
   */
  readonly view?: ReactNode
  /** Shown below the view, across the page, such as a list of what the view shows; the view shrinks to make room. */
  readonly below?: ReactNode
}

/** A page showing a place, such as a Home, a Storey or a Room, with its breadcrumb and heading in the top left corner. */
export const PlacePage = ({ heading, breadcrumb, children, view, below }: PlacePageProps) => (
  <main className="flex h-svh flex-col">
    <div className="relative flex min-h-0 flex-1 flex-col items-start md:flex-row">
      <div className="relative z-10 flex flex-col gap-3 p-4">
        <header className="flex flex-col gap-1">
          {breadcrumb}
          <h1 className="font-heading text-xl font-semibold tracking-tight">{heading}</h1>
        </header>
        {children}
      </div>
      {view}
    </div>
    {/* At most half the page, so the view keeps the rest. */}
    {below && (
      <>
        <Separator />
        <div className="max-h-[50svh] shrink-0 overflow-y-auto p-4">{below}</div>
      </>
    )}
  </main>
)
