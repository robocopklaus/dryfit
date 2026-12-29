import { getRouteApi, Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { type Crumb, homesCrumb, PageHeader } from '@/components/page-header.tsx'
import { Sidebar } from '@/components/ui/sidebar.tsx'
import { SidebarProvider } from '@/components/ui/sidebar-provider.tsx'
import type { Home, SavedRoom, Storey } from '@/domain/index.ts'

const rootRoute = getRouteApi('__root__')

interface PlacePageProps {
  readonly home: Home
  readonly storey?: Storey
  /** Only with its Storey; the page shows the lowest of the three it is given. */
  readonly room?: SavedRoom
  /** The switches of the view, in the header. */
  readonly switches?: ReactNode
  /** The place itself, such as a Room in 3D: it fills the space below the header. */
  readonly view: ReactNode
  /** Below the view, such as what a narrow screen says of the Furnishing shown. */
  readonly line?: ReactNode
  /**
   * Shown in a sidebar on the right, such as a Room's facts or a Storey's Rooms: beside the view on a wide screen, open
   * until a person closes it, and a sheet opened from the header or `line` on a narrow one. Without them the page has no
   * right sidebar.
   */
  readonly details?: ReactNode
}

/**
 * A page showing a place, a Home, a Storey or a Room, headed by its breadcrumb: Homes › Home (› Storey (› Room)), without
 * the Homes where only one is saved, as their link would lead back to it.
 */
export const PlacePage = ({ home, storey, room, switches, view, line, details }: PlacePageProps) => {
  const { homes, isRightSidebarOpen } = rootRoute.useLoaderData()
  const above: Crumb[] = homes.length > 1 ? [homesCrumb()] : []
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
          from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          to="/homes/$homeSlug/storeys/$storeySlug"
          params={{ homeSlug: home.slug, storeySlug: storey.slug }}
          // Keeps the Plan, but neither the Furnishing nor the Piece, which only the Room has.
          search={previous => ({ view: previous.view })}
          activeOptions={{ exact: true }}
        />
      )
    })
  return (
    <SidebarProvider side="right" defaultOpen={isRightSidebarOpen} className="min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader
          above={above}
          current={(room ?? storey ?? home).name}
          switches={switches}
          hasDetails={Boolean(details)}
        />
        <div className="relative flex min-h-0 flex-1 flex-col">{view}</div>
        {line}
      </div>
      {details && <Sidebar side="right">{details}</Sidebar>}
    </SidebarProvider>
  )
}
