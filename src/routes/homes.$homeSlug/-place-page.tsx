import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { type Crumb, homesCrumb, PageHeader } from '@/components/page-header.tsx'
import { Sidebar, SidebarProvider } from '@/components/ui/sidebar.tsx'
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
   * narrow ones, or, positioned absolutely, the whole space below the header.
   */
  readonly view?: ReactNode
  /**
   * Shown in a sidebar on the right, such as a list of what the view shows: open beside the view on a wide screen, and
   * a sheet opened from the header on a narrow one. Without them the page has no right sidebar.
   */
  readonly details?: ReactNode
  /** PROTOTYPE: shown below the view. */
  readonly below?: ReactNode
  /** PROTOTYPE: whether a narrow screen has no trigger for the details, as `below` shows them. */
  readonly isDetailsWideOnly?: boolean
}

/** A page showing a place, a Home, a Storey or a Room, headed by its breadcrumb: Homes › Home (› Storey (› Room)). */
export const PlacePage = ({
  home,
  storey,
  room,
  switches,
  children,
  view,
  details,
  below,
  isDetailsWideOnly
}: PlacePageProps) => {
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
    // Open on a wide screen each time the page mounts, as the right sidebar's provider writes no cookie: a Room page
    // mounts anew for each Room, and keeps its state as its Furnishings switch.
    <SidebarProvider side="right" className="min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader
          above={above}
          current={(room ?? storey ?? home).name}
          switches={switches}
          hasDetails={Boolean(details)}
          isDetailsWideOnly={isDetailsWideOnly}
        />
        <div className="relative flex min-h-0 flex-1 flex-col items-start md:flex-row">
          {children && <div className="relative z-10 flex flex-col gap-3 p-4">{children}</div>}
          {view}
        </div>
        {below}
      </div>
      {details && <Sidebar side="right">{details}</Sidebar>}
    </SidebarProvider>
  )
}
