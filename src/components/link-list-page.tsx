import type { ReactElement, ReactNode } from 'react'

interface LinkListPageProps {
  readonly heading: string
  /** Shows where the page sits, above its heading. */
  readonly breadcrumb?: ReactNode
  /** Says the list is empty when there are no links. */
  readonly emptyMessage: string
  /** Each link carries a key. */
  readonly links: ReactElement[]
}

/** A page that lists links to the places one level down, such as the Storeys of a Home. */
export const LinkListPage = ({ heading, breadcrumb, emptyMessage, links }: LinkListPageProps) => (
  <main className="mx-auto flex max-w-2xl flex-col gap-6 p-8">
    <header className="flex flex-col gap-2">
      {breadcrumb}
      <h1 className="font-heading text-4xl font-semibold tracking-tight">{heading}</h1>
    </header>
    {links.length ? (
      <ul className="flex flex-col gap-2 text-lg [&_a]:underline [&_a]:underline-offset-4">
        {links.map(link => (
          <li key={link.key}>{link}</li>
        ))}
      </ul>
    ) : (
      <p className="text-muted-foreground">{emptyMessage}</p>
    )}
  </main>
)
