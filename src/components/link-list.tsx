import type { ReactElement } from 'react'

interface LinkListProps {
  /** Says the list is empty when there are no links. */
  readonly emptyMessage: string
  /** Each link carries a key. */
  readonly links: ReactElement[]
}

/** Links to the places one level down, such as the Storeys of a Home, or a text that there are none. */
export const LinkList = ({ emptyMessage, links }: LinkListProps) =>
  links.length ? (
    <ul className="flex flex-col gap-2 text-lg [&_a]:underline [&_a]:underline-offset-4">
      {links.map(link => (
        <li key={link.key}>{link}</li>
      ))}
    </ul>
  ) : (
    <p className="text-muted-foreground">{emptyMessage}</p>
  )
