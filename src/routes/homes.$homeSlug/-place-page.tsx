import type { ReactNode } from 'react'

interface PlacePageProps {
  readonly heading: string
  /** Shows where the page sits, above its heading; a Home's page, with nothing above it, has none. */
  readonly breadcrumb?: ReactNode
  /** Shown under the heading. */
  readonly children?: ReactNode
  /**
   * The place itself, such as a Room in 3D: it fills the space beside the heading on wide screens and below it on narrow
   * ones, or, positioned absolutely, the whole page behind it.
   */
  readonly view?: ReactNode
}

/** A page showing a place, such as a Home, a Storey or a Room, with its breadcrumb and heading in the top left corner. */
export const PlacePage = ({ heading, breadcrumb, children, view }: PlacePageProps) => (
  <main className="relative flex h-svh flex-col items-start md:flex-row">
    <div className="relative z-10 flex flex-col gap-3 p-4">
      <header className="flex flex-col gap-1">
        {breadcrumb}
        <h1 className="font-heading text-xl font-semibold tracking-tight">{heading}</h1>
      </header>
      {children}
    </div>
    {view}
  </main>
)
