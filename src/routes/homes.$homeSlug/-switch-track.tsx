import type { ReactNode } from 'react'

interface SwitchTrackProps {
  /** Names what the links switch between, for assistive technology. */
  readonly label: string
  /** Links in the `switch` button variant, the one shown marked as the current page. */
  readonly children: ReactNode
}

/** The muted track a switch's links sit on, as Tabs draw their list. */
export const SwitchTrack = ({ label, children }: SwitchTrackProps) => (
  <nav aria-label={label} className="flex w-fit gap-0.5 rounded-lg bg-muted p-[3px]">
    {children}
  </nav>
)
