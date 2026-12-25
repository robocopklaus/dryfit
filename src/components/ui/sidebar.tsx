import * as React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { PanelLeftIcon, PanelRightIcon } from 'lucide-react'
import { m } from '@/paraglide/messages.js'

const SIDEBAR_COOKIE_NAME = 'sidebar_state'
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'
const MOBILE_QUERY = '(max-width: 767px)'
const isMobileScreen = () => window.matchMedia(MOBILE_QUERY).matches

const subscribeToScreen = (onChange: () => void): (() => void) => {
  const mql = window.matchMedia(MOBILE_QUERY)
  mql.addEventListener('change', onChange)
  return () => mql.removeEventListener('change', onChange)
}

interface SidebarContextProps {
  isOpen: boolean
  isOpenMobile: boolean
  setOpenMobile: (isOpen: boolean) => void
  isMobile: boolean
  toggleSidebar: () => void
}

type SidebarSide = 'left' | 'right'

/** Each sidebar's state by its side, as a provider nested in another adds its own. */
const SidebarContext = React.createContext<Partial<Record<SidebarSide, SidebarContextProps>>>({})

function useSidebar(side: SidebarSide = 'left') {
  const context = React.useContext(SidebarContext)[side]
  if (!context) throw new Error(`useSidebar must be used within a SidebarProvider of the ${side} side.`)
  return context
}

interface SidebarProviderProps extends React.ComponentProps<'div'> {
  defaultOpen?: boolean
  /** Only the left one keeps its state in the cookie and toggles on ⌘B, which a right one nested in it leaves alone. */
  side?: SidebarSide
}

function SidebarProvider({ defaultOpen = true, side = 'left', className, children, ...props }: SidebarProviderProps) {
  const outerSidebars = React.useContext(SidebarContext)
  // The server renders a wide screen.
  const isMobile = React.useSyncExternalStore(subscribeToScreen, isMobileScreen, () => false)
  const [isOpenMobile, setOpenMobile] = React.useState(false)
  const [isOpen, setOpen] = React.useState(defaultOpen)

  // Toggles the sheet on a narrow screen, and on a wide one the sidebar, keeping the left one's state in the cookie.
  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile(isOpenBefore => !isOpenBefore)
      return
    }
    setOpen(!isOpen)
    if (side === 'left')
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${!isOpen}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
  }, [isMobile, isOpen, side])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (side === 'left' && event.key === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [side, toggleSidebar])

  const contextValue = React.useMemo(
    () => ({ ...outerSidebars, [side]: { isOpen, isMobile, isOpenMobile, setOpenMobile, toggleSidebar } }),
    [outerSidebars, side, isOpen, isMobile, isOpenMobile, toggleSidebar]
  )

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        className={cn('group/sidebar-wrapper flex min-h-svh w-full', className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

interface SideProps {
  side?: SidebarSide
}

/** The left sidebar has colours of its own, and the right one, which shows a page's details, the page's. */
const sideColours: Record<SidebarSide, string> = {
  left: 'border-sidebar-border bg-sidebar text-sidebar-foreground',
  right: 'bg-background text-foreground'
}

/** Collapses offcanvas on a wide screen and is a sheet on a narrow one: there is no icon rail. */
function Sidebar({ side = 'left', children, ...props }: Omit<React.ComponentProps<'div'>, 'className'> & SideProps) {
  const { isMobile, isOpen, isOpenMobile, setOpenMobile } = useSidebar(side)

  if (isMobile) {
    return (
      <Sheet open={isOpenMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          side={side}
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className={cn('w-72 p-0', sideColours[side])}
        >
          <SheetTitle className="sr-only">{side === 'left' ? m.sidebar() : m.details()}</SheetTitle>
          <div className="flex h-full w-full flex-col" {...props}>
            {children}
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <div
      className="group peer hidden md:block"
      data-state={isOpen ? 'expanded' : 'collapsed'}
      data-collapsible={isOpen ? '' : 'offcanvas'}
      data-side={side}
      data-slot="sidebar"
    >
      <div
        data-slot="sidebar-gap"
        className="relative w-64 bg-transparent transition-[width] duration-200 ease-linear group-data-[collapsible=offcanvas]:w-0"
      />
      <div
        data-slot="sidebar-container"
        className={cn(
          'fixed inset-y-0 z-10 hidden h-svh w-64 transition-[left,right] duration-200 ease-linear group-data-[side=left]:left-0 group-data-[side=left]:border-r group-data-[side=left]:group-data-[collapsible=offcanvas]:-left-64 group-data-[side=right]:right-0 group-data-[side=right]:border-l group-data-[side=right]:group-data-[collapsible=offcanvas]:-right-64 md:flex',
          sideColours[side]
        )}
        {...props}
      >
        <div data-sidebar="sidebar" data-slot="sidebar-inner" className="flex size-full flex-col">
          {children}
        </div>
      </div>
    </div>
  )
}

function SidebarTrigger({ side = 'left', ...props }: React.ComponentProps<typeof Button> & SideProps) {
  const { toggleSidebar } = useSidebar(side)

  return (
    <Button
      data-sidebar="trigger"
      data-side={side}
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon-sm"
      {...mergeProps<typeof Button>({ onClick: toggleSidebar }, props)}
    >
      {side === 'left' ? <PanelLeftIcon /> : <PanelRightIcon />}
      <span className="sr-only">{side === 'left' ? m.toggleSidebar() : m.toggleDetails()}</span>
    </Button>
  )
}

function SidebarInset({ className, ...props }: React.ComponentProps<'main'>) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn('relative flex w-full flex-1 flex-col bg-background', className)}
      {...props}
    />
  )
}

function SidebarHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn('flex flex-col gap-2 p-2', className)}
      {...props}
    />
  )
}

function SidebarFooter(props: Omit<React.ComponentProps<'div'>, 'className'>) {
  return <div data-slot="sidebar-footer" data-sidebar="footer" className="flex flex-col gap-2 p-2" {...props} />
}

function SidebarContent(props: Omit<React.ComponentProps<'div'>, 'className'>) {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className="no-scrollbar flex min-h-0 flex-1 flex-col gap-0 overflow-auto"
      {...props}
    />
  )
}

function SidebarGroup(props: Omit<React.ComponentProps<'div'>, 'className'>) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className="relative flex w-full min-w-0 flex-col p-2"
      {...props}
    />
  )
}

function SidebarMenu(props: Omit<React.ComponentProps<'ul'>, 'className'>) {
  return <ul data-slot="sidebar-menu" data-sidebar="menu" className="flex w-full min-w-0 flex-col gap-0" {...props} />
}

function SidebarMenuItem(props: Omit<React.ComponentProps<'li'>, 'className'>) {
  return <li data-slot="sidebar-menu-item" data-sidebar="menu-item" className="group/menu-item relative" {...props} />
}

/** Marks a link to the current page, as the router gives it `aria-current`. */
function SidebarMenuButton({ render, className, ...props }: useRender.ComponentProps<'button'>) {
  return useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      {
        className: cn(
          'peer/menu-button group/menu-button flex h-8 w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm ring-sidebar-ring outline-hidden transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-[current=page]:bg-sidebar-primary aria-[current=page]:font-medium aria-[current=page]:text-sidebar-primary-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate',
          className
        )
      },
      props
    ),
    render,
    state: { slot: 'sidebar-menu-button', sidebar: 'menu-button' }
  })
}

function SidebarMenuSub(props: Omit<React.ComponentProps<'ul'>, 'className'>) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className="mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5"
      {...props}
    />
  )
}

/** Marks a link to the current page, as the router gives it `aria-current`. */
function SidebarMenuSubButton({ render, ...props }: Omit<useRender.ComponentProps<'a'>, 'className'>) {
  return useRender({
    defaultTagName: 'a',
    props: mergeProps<'a'>(
      {
        className:
          'flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 text-sm text-sidebar-foreground ring-sidebar-ring outline-hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-[current=page]:bg-sidebar-primary aria-[current=page]:font-medium aria-[current=page]:text-sidebar-primary-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-accent-foreground'
      },
      props
    ),
    render,
    state: { slot: 'sidebar-menu-sub-button', sidebar: 'menu-sub-button' }
  })
}

export {
  SIDEBAR_COOKIE_NAME,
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
  SidebarMenuSubButton,
  SidebarProvider,
  SidebarTrigger,
  useSidebar
}
