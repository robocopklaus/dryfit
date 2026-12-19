import type { ReactNode } from 'react'
import { Outlet, createRootRoute, HeadContent, Scripts, retainSearchParams } from '@tanstack/react-router'
import { isDrawingLook, PrototypeSwitcher, useVariant, variantSearchSchema } from '@/components/prototype-variant.tsx'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import appCss from '@/styles.css?url'

interface RootDocumentProps {
  readonly children: ReactNode
}

const RootDocument = ({ children }: RootDocumentProps) => (
  // PROTOTYPE: the look the variant draws in, so the tokens three reads are set before it reads them.
  <html lang={getLocale()} data-look={isDrawingLook(useVariant()) ? 'drawing' : undefined}>
    <head>
      <HeadContent />
    </head>
    <body>
      {children}
      <Scripts />
    </body>
  </html>
)

const RootComponent = () => (
  <RootDocument>
    <Outlet />
    <PrototypeSwitcher />
  </RootDocument>
)

const NotFound = () => (
  <main className="grid min-h-svh place-items-center">
    <h1 className="font-heading text-4xl font-semibold tracking-tight">{m.pageNotFound()}</h1>
  </main>
)

export const Route = createRootRoute({
  // PROTOTYPE: `variant` rides along on every link and redirect.
  validateSearch: variantSearchSchema,
  search: { middlewares: [retainSearchParams(['variant'])] },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'DryFit' }
    ],
    links: [{ rel: 'stylesheet', href: appCss }]
  }),
  component: RootComponent,
  notFoundComponent: NotFound
})
