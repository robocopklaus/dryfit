import { Link, useMatch } from '@tanstack/react-router'
import { ChevronsUpDownIcon } from 'lucide-react'
import { homesCrumb } from '@/components/page-header.tsx'
import { SettingsMenu } from '@/components/settings-menu.tsx'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu.tsx'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton
} from '@/components/ui/sidebar.tsx'
import { useSidebar } from '@/components/ui/sidebar-provider.tsx'
import { chosenFurnishingOf, type Home } from '@/domain/index.ts'
import type { loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'
// A file of its own, as Vite would put one this small into the page.
import markUrl from '@/mark.svg?no-inline'

type SavedHomes = Awaited<ReturnType<typeof loadHomes>>

/** A link in the sidebar marks only its own page, whatever search params the page or the link has. */
const currentPageOnly = { exact: true, includeSearch: false }

interface HomeTreeProps {
  readonly home: Home
}

/**
 * A link to the Home's page reading Overview, as the sidebar's top already shows the Home's Name, then each
 * Storey, highest first, as they stand, linking to it and listing its Rooms, each opening with its Chosen Furnishing.
 * While the page shows a Plan, the links to Storeys and Rooms lead to Plans too.
 */
const HomeTree = ({ home }: HomeTreeProps) => {
  // Of the Storey's match, as a Home has no Plan, though its URL may carry a `view`.
  const view = useMatch({
    from: '/homes/$homeSlug/storeys/$storeySlug',
    shouldThrow: false,
    select: ({ search }) => search.view
  })
  return (
    <>
      <SidebarGroup>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/homes/$homeSlug" params={{ homeSlug: home.slug }} activeOptions={currentPageOnly} />}
            >
              {m.overview()}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>
      {home.storeys.toReversed().map(storey => (
        <SidebarGroup key={storey.id}>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                render={
                  <Link
                    to="/homes/$homeSlug/storeys/$storeySlug"
                    params={{ homeSlug: home.slug, storeySlug: storey.slug }}
                    search={{ view }}
                    activeOptions={currentPageOnly}
                  />
                }
              >
                {storey.name}
              </SidebarMenuButton>
              {storey.rooms.length > 0 && (
                <SidebarMenuSub>
                  {storey.rooms.map(room => (
                    <SidebarMenuItem key={room.id}>
                      <SidebarMenuSubButton
                        render={
                          <Link
                            to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
                            params={{ homeSlug: home.slug, storeySlug: storey.slug, roomSlug: room.slug }}
                            search={{ view, furnishing: chosenFurnishingOf(room)?.slug }}
                            activeOptions={currentPageOnly}
                          />
                        }
                      >
                        {room.name}
                      </SidebarMenuSubButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenuSub>
              )}
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  )
}

interface HomeSwitcherProps {
  readonly home: Home
  readonly homes: SavedHomes
}

/** The Home's Name, opening a menu of every Home by Name, each linking to its page, and of the link to the Homes. */
const HomeSwitcher = ({ home, homes }: HomeSwitcherProps) => {
  const { label, link } = homesCrumb()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton className="font-semibold" />}>
            <span className="truncate">{home.name}</span>
            <ChevronsUpDownIcon className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuGroup>
              {homes.map(({ id, slug, name }) => (
                <DropdownMenuItem
                  key={id}
                  render={<Link to="/homes/$homeSlug" params={{ homeSlug: slug }} activeOptions={currentPageOnly} />}
                >
                  {name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={link}>{label}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

interface AppSidebarProps {
  /** The Home the page lies in; none on the start page or the not-found page. */
  readonly home: Home | undefined
  readonly homes: SavedHomes
}

/** Within a Home, the Home switcher, or its Name alone where no other is saved, over its tree; elsewhere DryFit over every Home. */
export const AppSidebar = ({ home, homes }: AppSidebarProps) => {
  const { setOpenMobile } = useSidebar()
  return (
    // Following a link closes the sheet on a narrow screen, which would otherwise cover the page the link opens.
    <Sidebar onClick={({ target }) => target instanceof Element && target.closest('a') && setOpenMobile(false)}>
      <SidebarHeader className="h-12 flex-row items-center border-b border-sidebar-border">
        <img src={markUrl} alt="" className="size-7" />
        {home && homes.length > 1 ? (
          <HomeSwitcher home={home} homes={homes} />
        ) : (
          <span className="truncate px-2 text-sm font-semibold">{home?.name ?? m.appName()}</span>
        )}
      </SidebarHeader>
      <SidebarContent>
        {home ? (
          <HomeTree home={home} />
        ) : (
          <SidebarGroup>
            <SidebarMenu>
              {homes.map(({ id, slug, name }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    render={<Link to="/homes/$homeSlug" params={{ homeSlug: slug }} activeOptions={currentPageOnly} />}
                  >
                    {name}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <SettingsMenu />
      </SidebarFooter>
    </Sidebar>
  )
}
