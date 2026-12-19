import type { ReactNode } from 'react'
import { cn } from 'cn'

interface SwitchTrackProps {
  /** Names what the links switch between, for assistive technology. */
  readonly label: string
  readonly isVertical?: boolean
  /** Links in the `switch` button variant, the one shown marked as the current page. */
  readonly children: ReactNode
}

/** The muted track a switch's links sit on, as Tabs draw their list, its current link raised onto the background. */
export const SwitchTrack = ({ label, isVertical, children }: SwitchTrackProps) => (
  <nav
    aria-label={label}
    className={cn(
      'flex w-fit gap-0.5 rounded-lg bg-muted/90 p-[3px] shadow-sm ring-1 ring-foreground/10 backdrop-blur',
      isVertical && 'flex-col'
    )}
  >
    {children}
  </nav>
)
