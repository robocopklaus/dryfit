import type { ReactNode } from 'react'

interface ViewControlsProps {
  /** Switches that change what the view shows, in its top left corner. */
  readonly children?: ReactNode
  /** Controls of the view itself, such as a camera reset, in its top right corner. */
  readonly end?: ReactNode
}

/** PROTOTYPE (prototype/group-b): the view's controls laid over it, the view still taking a drag between them. */
export const ViewControls = ({ children, end }: ViewControlsProps) => (
  <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
    <div className="pointer-events-auto flex flex-wrap items-start gap-2">{children}</div>
    <div className="pointer-events-auto flex gap-2">{end}</div>
  </div>
)
