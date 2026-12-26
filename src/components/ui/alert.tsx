import * as React from 'react'

function Alert(props: Omit<React.ComponentProps<'div'>, 'className'>) {
  return <div data-slot="alert" role="alert" className="grid w-full gap-2 text-left text-sm" {...props} />
}

/** Barrier tape, as the Alert says only what does not fit, the one thing `docs/identity.md` keeps red for. */
function AlertTitle({ children, ...props }: Omit<React.ComponentProps<'div'>, 'className'>) {
  return (
    <div
      data-slot="alert-title"
      className="flex h-9 items-stretch border-2 border-destructive bg-destructive text-destructive-foreground before:w-6 before:bg-barrier-tape after:w-6 after:bg-barrier-tape"
      {...props}
    >
      <span className="flex-1 self-center text-center text-base font-medium">{children}</span>
    </div>
  )
}

function AlertDescription(props: Omit<React.ComponentProps<'div'>, 'className'>) {
  return <div data-slot="alert-description" className="text-balance md:text-pretty" {...props} />
}

export { Alert, AlertTitle, AlertDescription }
