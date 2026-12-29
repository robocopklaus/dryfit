import * as React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { type SidebarSide, useSidebar } from '@/components/ui/sidebar-provider'
import { PanelLeftIcon, PanelRightIcon } from 'lucide-react'
import { m } from '@/paraglide/messages.js'

interface SideProps {
  side?: SidebarSide
}

/** As `docs/identity.md` says, the left sidebar lies on the mat and the right one, a page's details, on the page. */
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
          'peer/menu-button group/menu-button flex min-h-8 w-full items-center gap-2 overflow-hidden rounded-md px-2 py-1.5 text-left text-sm wrap-anywhere ring-sidebar-ring outline-hidden transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-[current=page]:bg-sidebar-primary aria-[current=page]:font-medium aria-[current=page]:text-sidebar-primary-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate',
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
          'flex min-h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 py-1 text-sm wrap-anywhere text-sidebar-foreground ring-sidebar-ring outline-hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-[current=page]:bg-sidebar-primary aria-[current=page]:font-medium aria-[current=page]:text-sidebar-primary-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0'
      },
      props
    ),
    render,
    state: { slot: 'sidebar-menu-sub-button', sidebar: 'menu-sub-button' }
  })
}

export {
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
  SidebarTrigger
}
