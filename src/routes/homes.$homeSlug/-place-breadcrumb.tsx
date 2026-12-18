import { Link } from '@tanstack/react-router'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb.tsx'
import type { Home, SavedRoom, Storey } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'

interface PlaceBreadcrumbProps {
  readonly home: Home
  readonly storey?: Storey
  /** Only with its Storey. */
  readonly room?: SavedRoom
}

/** Homes › Home (› Storey (› Room)), each part but the last linking to its page. */
export const PlaceBreadcrumb = ({ home, storey, room }: PlaceBreadcrumbProps) => (
  <Breadcrumb aria-label={m.breadcrumb()}>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink render={<Link to="/" activeOptions={{ exact: true }} />}>{m.homesTitle()}</BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        {storey ? (
          <BreadcrumbLink
            render={<Link to="/homes/$homeSlug" params={{ homeSlug: home.slug }} activeOptions={{ exact: true }} />}
          >
            {home.name}
          </BreadcrumbLink>
        ) : (
          <BreadcrumbPage>{home.name}</BreadcrumbPage>
        )}
      </BreadcrumbItem>
      {storey && (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {room ? (
              <BreadcrumbLink
                render={
                  <Link
                    to="/homes/$homeSlug/storeys/$storeySlug"
                    params={{ homeSlug: home.slug, storeySlug: storey.slug }}
                    activeOptions={{ exact: true }}
                  />
                }
              >
                {storey.name}
              </BreadcrumbLink>
            ) : (
              <BreadcrumbPage>{storey.name}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
        </>
      )}
      {storey && room && (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{room.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </>
      )}
    </BreadcrumbList>
  </Breadcrumb>
)
