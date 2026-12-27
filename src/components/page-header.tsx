import { Link } from '@tanstack/react-router'
import { EllipsisIcon } from 'lucide-react'
import { Fragment, type ReactElement, type ReactNode } from 'react'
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
  /** The switches of the view, such as between 3D and Plan. */
  readonly switches?: ReactNode
  /** Whether the page has a right sidebar of details, whose trigger the header then ends with. */
  readonly hasDetails?: boolean
  /** PROTOTYPE */
  readonly isDetailsWideOnly?: boolean | undefined
}

/**
 * Heads the space beside the sidebars: the left sidebar's trigger, the breadcrumb, the places above the current one each
 * linking to its page, the switches of the view, and at the far right the right sidebar's trigger when the page has one.
 * Switches that do not fit beside each other wrap one below the other. On a narrow screen the places above hide behind
 * an ellipsis that opens them as a menu, and the switches move to a second row. The page's one heading names the current
 * place for assistive technology alone, as the breadcrumb shows it.
 */
export const PageHeader = ({ above, current, switches, hasDetails, isDetailsWideOnly }: PageHeaderProps) => (
  <header className="flex shrink-0 flex-wrap items-center gap-x-4 border-b px-4">
    {/* With the header's border as tall as the sidebar's top, `h-12`, so their borders line up. */}
    <div className="flex h-[calc(--spacing(12)-1px)] min-w-0 items-center gap-2">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-center" />
      <Breadcrumb aria-label={m.breadcrumb()} className="min-w-0">
        <BreadcrumbList className="flex-nowrap">
          {above.length > 0 && (
            <>
              <BreadcrumbItem className="md:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={m.pagesAbove()} className="flex items-center hover:text-foreground">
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
    </div>
    {/* So whatever follows them in the header keeps to the first row, they take only the space it has left, as long as
        the widest of them fits there, and on a narrow screen come last. */}
    {switches && (
      <div className="flex flex-wrap items-center gap-2 max-md:order-last max-md:w-full max-md:pb-2 md:flex-1 md:py-1">
        {switches}
      </div>
    )}
    <h1 className="sr-only">{current}</h1>
    {hasDetails && (
      <SidebarTrigger side="right" className={isDetailsWideOnly ? '-mr-1 ml-auto max-md:hidden' : '-mr-1 ml-auto'} />
    )}
  </header>
)
