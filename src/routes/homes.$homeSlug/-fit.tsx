import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

interface FitProps {
  readonly conflictCount: number
}

/** The number of conflicts on a scrap of barrier tape, or that every Piece fits. */
export const Fit = ({ conflictCount }: FitProps) =>
  conflictCount === 0 ? (
    // On the yellow of the current row, quiet print is too weak.
    <span className="shrink-0 text-xs leading-5 text-muted-foreground group-aria-[current=page]/row:text-ruler-print">
      {m.fits()}
    </span>
  ) : (
    <span className="flex h-5 shrink-0 items-stretch border border-destructive bg-destructive text-xs font-medium text-destructive-foreground tabular-nums before:w-2.5 before:bg-barrier-tape">
      <span aria-hidden className="self-center px-1.5">
        {new Intl.NumberFormat(getLocale()).format(conflictCount)}
      </span>
      <span className="sr-only">{m.conflictCount({ count: conflictCount })}</span>
    </span>
  )
