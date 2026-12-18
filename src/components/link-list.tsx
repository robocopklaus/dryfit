import type { ReactElement } from 'react'

interface LinkListProps {
  /** Each link carries a key. */
  readonly links: ReactElement[]
}

/** Links to the places one level down, such as the Storeys of a Home, or nothing when there are none. */
export const LinkList = ({ links }: LinkListProps) =>
  links.length > 0 && (
    <ul className="flex flex-col gap-2 text-lg [&_a]:underline [&_a]:underline-offset-4">
      {links.map(link => (
        <li key={link.key}>{link}</li>
      ))}
    </ul>
  )
