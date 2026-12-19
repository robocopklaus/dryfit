import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { type Crumb, homesCrumb, PageHeader } from '@/components/page-header.tsx'
import { Separator } from '@/components/ui/separator.tsx'
import type { Home, SavedRoom, Storey } from '@/domain/index.ts'

interface PlacePageProps {
  readonly home: Home
  readonly storey?: Storey
  /** Only with its Storey; the page shows the lowest of the three it is given. */
  readonly room?: SavedRoom
  /** The switches of the view, in the header. */
  readonly switches?: ReactNode
  /** Shown in the top left corner, over the view. */
  readonly children?: ReactNode
  /**
   * The place itself, such as a Room in 3D: it fills the space beside `children` on wide screens and below them on
   * narrow ones, or, positioned absolutely, the whole space below the header and above what `below` shows.
   */
  readonly view?: ReactNode
  /** Shown below the view, across the page, such as a list of what the view shows; the view shrinks to make room. */
  readonly below?: ReactNode
}

/** A page showing a place, a Home, a Storey or a Room, headed by its breadcrumb: Homes › Home (› Storey (› Room)). */
export const PlacePage = ({ home, storey, room, switches, children, view, below }: PlacePageProps) => {
  const above: Crumb[] = [homesCrumb()]
  if (storey)
    above.push({
      label: home.name,
      link: <Link to="/homes/$homeSlug" params={{ homeSlug: home.slug }} activeOptions={{ exact: true }} />
    })
  if (storey && room)
    above.push({
      label: storey.name,
      link: (
        <Link
          to="/homes/$homeSlug/storeys/$storeySlug"
          params={{ homeSlug: home.slug, storeySlug: storey.slug }}
          activeOptions={{ exact: true }}
        />
      )
    })
  return (
    <>
      <PageHeader above={above} current={(room ?? storey ?? home).name} switches={switches} />
      <div className="relative flex min-h-0 flex-1 flex-col items-start md:flex-row">
        {children && <div className="relative z-10 flex flex-col gap-3 p-4">{children}</div>}
        {view}
      </div>
      {/* At most half the page, so the view keeps the rest. */}
      {below && (
        <>
          <Separator />
          <div className="max-h-[50svh] shrink-0 overflow-y-auto p-4">{below}</div>
        </>
      )}
    </>
  )
}
