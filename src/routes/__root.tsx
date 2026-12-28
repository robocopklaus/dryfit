import { type ReactNode, useEffect } from 'react'
import { HeadContent, Link, Outlet, Scripts, createRootRoute, useMatch, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { ChevronsUpDownIcon } from 'lucide-react'
import { getCookie } from '@tanstack/react-start/server'
import { z } from 'zod'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { homesCrumb, PageHeader } from '@/components/page-header.tsx'
import { applyPickedTheme, SettingsMenu, THEME_COOKIE_NAME } from '@/components/settings-menu.tsx'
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
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton
} from '@/components/ui/sidebar.tsx'
import { sidebarCookieNames, SidebarProvider, useSidebar } from '@/components/ui/sidebar-provider.tsx'
import type { Home } from '@/domain/index.ts'
import { loadHomes } from '@/lib/db.server.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import appCss from '@/styles.css?url'
// A file of its own, as Vite would put one this small into the page.
import markUrl from '@/mark.svg?no-inline'

const pickedThemeSchema = z.enum(['light', 'dark']).optional().catch(undefined)

/**
 * Every saved Home, and whether each sidebar is open and which theme is picked, as their cookies keep them, so the server
 * renders them as the browser last showed them; without its cookie a sidebar is open, and no theme is picked.
 */
const getShell = createServerFn({ method: 'GET' }).handler(async () => ({
  homes: await loadHomes(),
  isLeftSidebarOpen: getCookie(sidebarCookieNames.left) !== 'false',
  isRightSidebarOpen: getCookie(sidebarCookieNames.right) !== 'false',
  pickedTheme: pickedThemeSchema.parse(getCookie(THEME_COOKIE_NAME))
}))

/** A link in the sidebar marks only its own page, whatever search params the page has, and carries none itself. */
const currentPageOnly = { exact: true, includeSearch: false }

/**
 * The not-found page shows no place, even under one that exists: the root's match is marked not found, as the router
 * marks it to show that page, both for a URL no route matches and for a route that throws `notFound()`.
 */
const useIsPageNotFound = () => Route.useMatch({ select: ({ _notFound }) => _notFound === true })

interface HomeTreeProps {
  readonly home: Home
}

/**
 * A link to the Home's page reading Overview, as the Home switcher above already shows the Home's Name, then each
 * Storey, highest first, as they stand, linking to it and listing its Rooms.
 */
const HomeTree = ({ home }: HomeTreeProps) => (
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

interface HomeSwitcherProps {
  readonly home: Home
  readonly homes: Awaited<ReturnType<typeof loadHomes>>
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

/**
 * Within a Home, the Home switcher over its tree; elsewhere, such as on the start page or the not-found page, DryFit over
 * every Home.
 */
const AppSidebar = () => {
  const { homes } = Route.useLoaderData()
  const isPageNotFound = useIsPageNotFound()
  const loadedHome = useMatch({ from: '/homes/$homeSlug', shouldThrow: false })?.loaderData
  const home = isPageNotFound ? undefined : loadedHome
  const { setOpenMobile } = useSidebar()
  return (
    // Following a link closes the sheet on a narrow screen, which would otherwise cover the page the link opens.
    <Sidebar onClick={({ target }) => target instanceof Element && target.closest('a') && setOpenMobile(false)}>
      <SidebarHeader className="h-12 flex-row items-center border-b border-sidebar-border">
        <img src={markUrl} alt="" className="size-7" />
        {home ? (
          <HomeSwitcher home={home} homes={homes} />
        ) : (
          <span className="px-2 text-sm font-semibold">{m.appName()}</span>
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

interface RootDocumentProps {
  readonly children: ReactNode
}

/**
 * The Names of the places the page shows, from the current one up, such as "Study · Attic · Sample home – DryFit", or on
 * the not-found page its problem; DryFit alone on the start page.
 */
const PageTitle = () => {
  const isPageNotFound = useIsPageNotFound()
  const home = useMatch({ from: '/homes/$homeSlug', shouldThrow: false })?.loaderData
  const storey = useMatch({ from: '/homes/$homeSlug/storeys/$storeySlug', shouldThrow: false })?.loaderData
  const room = useMatch({
    from: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug',
    shouldThrow: false
  })?.loaderData
  const parts = isPageNotFound ? [m.pageNotFound()] : [room, storey, home].flatMap(place => (place ? [place.name] : []))
  return (
    <title>{parts.length > 0 ? m.pageTitle({ page: parts.join(' · '), appName: m.appName() }) : m.appName()}</title>
  )
}

const RootDocument = ({ children }: RootDocumentProps) => (
  // Missing when the loader failed.
  <html lang={getLocale()} data-theme={Route.useMatch().loaderData?.pickedTheme}>
    <head>
      <HeadContent />
      <PageTitle />
    </head>
    <body>
      {children}
      <Scripts />
    </body>
  </html>
)

/** The app shell every page sits in: the left sidebar, and beside it the page, which brings its own header. */
const AppShell = () => {
  const { isLeftSidebarOpen } = Route.useLoaderData()
  const router = useRouter()
  // Another tab may have picked a theme since, and the loader does not run again when a link leads to another page.
  useEffect(() => router.subscribe('onResolved', applyPickedTheme), [router])
  return (
    <SidebarProvider defaultOpen={isLeftSidebarOpen}>
      <AppSidebar />
      <SidebarInset className="h-svh min-w-0">
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  )
}

const NotFound = () => (
  <>
    <PageHeader above={[homesCrumb()]} current={m.pageNotFound()} />
    <EmptyMessage figure="tangle">{m.pageNotFound()}</EmptyMessage>
  </>
)

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: markUrl }
    ]
  }),
  loader: () => getShell(),
  shellComponent: RootDocument,
  component: AppShell,
  notFoundComponent: NotFound
})
