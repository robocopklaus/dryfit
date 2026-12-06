import type { ReactNode } from 'react'
import { Outlet, createRootRoute, HeadContent, Scripts } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import appCss from '@/styles.css?url'

interface RootDocumentProps {
  readonly children: ReactNode
}

const RootDocument = ({ children }: RootDocumentProps) => (
  <html lang={getLocale()}>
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
  </RootDocument>
)

const NotFound = () => (
  <main className="grid min-h-svh place-items-center">
    <h1 className="font-heading text-4xl font-semibold tracking-tight">{m.pageNotFound()}</h1>
  </main>
)

export const Route = createRootRoute({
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
