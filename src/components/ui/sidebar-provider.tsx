import * as React from 'react'
import { cn } from 'cn'

export type SidebarSide = 'left' | 'right'

/** The cookie that keeps whether each sidebar is open on a wide screen, so the server renders it as last shown. */
export const sidebarCookieNames: Record<SidebarSide, string> = { left: 'sidebar_state', right: 'details_state' }

const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'
const MOBILE_QUERY = '(max-width: 767px)'
const isMobileScreen = () => window.matchMedia(MOBILE_QUERY).matches

/**
 * How each sidebar was last toggled on a wide screen since the browser loaded DryFit, as each page mounts a right one of
 * its own while `defaultOpen` stays what the server read. Only a person's toggle writes it, so on the server it stays empty.
 */
const lastToggled: Partial<Record<SidebarSide, boolean>> = {}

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

/** Each sidebar's state by its side, as a provider nested in another adds its own. */
const SidebarContext = React.createContext<Partial<Record<SidebarSide, SidebarContextProps>>>({})

export function useSidebar(side: SidebarSide = 'left') {
  const context = React.useContext(SidebarContext)[side]
  if (!context) throw new Error(`useSidebar must be used within a SidebarProvider of the ${side} side.`)
  return context
}

interface SidebarProviderProps extends React.ComponentProps<'div'> {
  /** Whether the sidebar's cookie has it open. */
  defaultOpen: boolean
  /** Only the left one toggles on ⌘B, which a right one nested in it leaves alone. */
  side?: SidebarSide
}

export function SidebarProvider({ defaultOpen, side = 'left', className, children, ...props }: SidebarProviderProps) {
  const outerSidebars = React.useContext(SidebarContext)
  // The server renders a wide screen.
  const isMobile = React.useSyncExternalStore(subscribeToScreen, isMobileScreen, () => false)
  const [isOpenMobile, setOpenMobile] = React.useState(false)
  const [isOpen, setOpen] = React.useState(() => lastToggled[side] ?? defaultOpen)

  // Toggles the sheet on a narrow screen, and on a wide one the sidebar, keeping its state for later pages and visits.
  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile(isOpenBefore => !isOpenBefore)
      return
    }
    setOpen(!isOpen)
    lastToggled[side] = !isOpen
    document.cookie = `${sidebarCookieNames[side]}=${!isOpen}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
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
