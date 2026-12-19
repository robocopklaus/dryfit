import type { ReactNode } from 'react'
import { Separator } from '@/components/ui/separator.tsx'

interface PlacePageProps {
  readonly heading: string
  /** Shows where the page sits, above its heading. */
  readonly breadcrumb: ReactNode
  /** The side panel under the heading: navigation, such as a list of Storeys or Rooms, and what the view cannot say. */
  readonly children?: ReactNode
  /** The place itself, such as a Room in 3D, with its view controls laid over it. */
  readonly view?: ReactNode
  /** Shown below the view, across the page, such as a list of what the view shows; the view shrinks to make room. */
  readonly below?: ReactNode
}

/**
 * PROTOTYPE (prototype/group-b), the same in every variant: a page showing a place, its breadcrumb, heading and side
 * panel on the left and its view filling the rest, on paper. On a narrow screen the heading comes first, then the view
 * at full width with its controls on it, then the panel.
 */
export const PlacePage = ({ heading, breadcrumb, children, view, below }: PlacePageProps) => (
  <main className="flex min-h-svh flex-col md:h-svh">
    <div className="grid min-h-0 flex-1 grid-cols-1 content-start [grid-template-areas:'header'_'view'_'panel'] md:grid-cols-[19rem_1fr] md:grid-rows-[auto_1fr] md:content-stretch md:[grid-template-areas:'header_view'_'panel_view']">
      <header className="flex flex-col gap-1 p-4 [grid-area:header]">
        {breadcrumb}
        <h1 className="font-heading text-xl font-semibold tracking-tight">{heading}</h1>
      </header>
      <div className="relative flex h-[min(92vw,34rem)] min-h-0 bg-[var(--paper)] [grid-area:view] md:h-auto md:border-l">
        {view}
      </div>
      {children && (
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4 [grid-area:panel] md:pt-0">{children}</div>
      )}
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
