import { Link } from '@tanstack/react-router'
import { EllipsisIcon } from 'lucide-react'
import { Fragment, type ReactElement } from 'react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu.tsx'
import { Separator } from '@/components/ui/separator.tsx'
import { SidebarTrigger } from '@/components/ui/sidebar.tsx'
import { m } from '@/paraglide/messages.js'

/** A place above the one a page shows, in its breadcrumb. */
export interface Crumb {
  readonly label: string
  /** A `Link` to the place's page, without children, matching only that page exactly. */
  readonly link: ReactElement
}

/** The list of Homes, the place above every other. */
export const homesCrumb = (): Crumb => ({
  label: m.homesTitle(),
  link: <Link to="/" activeOptions={{ exact: true }} />
})

interface PageHeaderProps {
  /** From the highest down. */
  readonly above: Crumb[]
  /** Names the place the page shows. */
  readonly current: string
}

/**
 * Heads the space beside the sidebar: the sidebar's trigger and the breadcrumb, the places above the current one each
 * linking to its page. On a narrow screen they hide behind an ellipsis that opens them as a menu. The page's one heading
 * names the current place for assistive technology alone, as the breadcrumb shows it.
 */
export const PageHeader = ({ above, current }: PageHeaderProps) => (
  <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
    <SidebarTrigger className="-ml-1" />
    <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-center" />
    <Breadcrumb aria-label={m.breadcrumb()} className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {above.length > 0 && (
          <>
            <BreadcrumbItem className="md:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger aria-label={m.levelsAbove()} className="flex items-center hover:text-foreground">
                  <EllipsisIcon className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-auto">
                  <DropdownMenuGroup>
                    {above.map(({ label, link }, i) => (
                      <DropdownMenuItem key={i} render={link}>
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="md:hidden" />
          </>
        )}
        {above.map(({ label, link }, i) => (
          <Fragment key={i}>
            <BreadcrumbItem className="max-md:hidden">
              <BreadcrumbLink render={link}>{label}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="max-md:hidden" />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate">{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    <h1 className="sr-only">{current}</h1>
  </header>
)
