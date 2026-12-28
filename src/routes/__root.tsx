import { type ReactNode, useEffect } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, useMatch, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'
import { z } from 'zod'
import { AppSidebar } from '@/components/app-sidebar.tsx'
import { EmptyMessage } from '@/components/empty-message.tsx'
import { homesCrumb, PageHeader } from '@/components/page-header.tsx'
import { applyPickedTheme, THEME_COOKIE_NAME } from '@/components/settings-menu.tsx'
import { SidebarInset } from '@/components/ui/sidebar.tsx'
import { sidebarCookieNames, SidebarProvider } from '@/components/ui/sidebar-provider.tsx'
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

/**
 * The not-found page shows no place, even under one that exists: the root's match is marked not found, as the router
 * marks it to show that page, both for a URL no route matches and for a route that throws `notFound()`.
 */
const useIsPageNotFound = () => Route.useMatch({ select: ({ _notFound }) => _notFound === true })

interface RootDocumentProps {
  readonly children: ReactNode
}

/**
 * The Names of the Furnishing the page shows, if any, and of its places, from the current one up, such as "Sideboards ·
 * Study · Attic · Sample home – DryFit", or on the not-found page its problem; DryFit alone on the start page.
 */
const PageTitle = () => {
  const isPageNotFound = useIsPageNotFound()
  const home = useMatch({ from: '/homes/$homeSlug', shouldThrow: false })?.loaderData
  const storey = useMatch({ from: '/homes/$homeSlug/storeys/$storeySlug', shouldThrow: false })?.loaderData
  const roomMatch = useMatch({ from: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug', shouldThrow: false })
  const room = roomMatch?.loaderData
  const furnishing = room?.furnishings.find(({ slug }) => slug === roomMatch?.search.furnishing)
  const parts = isPageNotFound
    ? [m.pageNotFound()]
    : [furnishing, room, storey, home].flatMap(shown => (shown ? [shown.name] : []))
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
  const { homes, isLeftSidebarOpen } = Route.useLoaderData()
  const isPageNotFound = useIsPageNotFound()
  const home = useMatch({ from: '/homes/$homeSlug', shouldThrow: false })?.loaderData
  const router = useRouter()
  // Another tab may have picked a theme since, and the loader does not run again when a link leads to another page.
  useEffect(() => router.subscribe('onResolved', applyPickedTheme), [router])
  return (
    <SidebarProvider defaultOpen={isLeftSidebarOpen}>
      <AppSidebar home={isPageNotFound ? undefined : home} homes={homes} />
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
