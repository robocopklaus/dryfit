import { Link } from '@tanstack/react-router'
import { CheckIcon, ChevronUpIcon } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button.tsx'
import { useSidebar } from '@/components/ui/sidebar-provider.tsx'
import {
  chosenFurnishingOf,
  conflictCountOf,
  type PieceBox,
  type SavedProduct,
  type SavedRoom
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { pieceNumberOf, productSizeOf } from './-piece-text.ts'

/** What the list says of a Furnishing, or of the Room empty, which has neither a slug nor a number of conflicts. */
export interface FurnishingRow {
  readonly slug: string | undefined
  readonly name: string
  readonly isChosen: boolean
  readonly conflictCount: number | undefined
}

/** A row for each of the Room's Furnishings, then one for the Room empty; none for a Room without a Furnishing. */
export const furnishingRowsOf = (room: SavedRoom, products: SavedProduct[]): FurnishingRow[] => {
  if (room.furnishings.length === 0) return []
  const chosen = chosenFurnishingOf(room)
  return [
    ...room.furnishings.map(furnishing => ({
      slug: furnishing.slug,
      name: furnishing.name,
      isChosen: furnishing === chosen,
      conflictCount: conflictCountOf(room, furnishing, products)
    })),
    { slug: undefined, name: m.empty(), isChosen: false, conflictCount: undefined }
  ]
}

interface FurnishingRowsProps {
  /** At least one. */
  readonly rows: FurnishingRow[]
}

export const StillOpen = ({ rows }: FurnishingRowsProps) =>
  rows.every(({ isChosen }) => !isChosen) && (
    <span className="text-xs font-normal text-muted-foreground">{m.stillOpen()}</span>
  )

const Chosen = () => (
  <span className="flex items-center gap-1 text-xs">
    <CheckIcon className="size-3" />
    {m.chosenFurnishing()}
  </span>
)

interface FitProps {
  readonly conflictCount: number
}

/** The number of conflicts on a scrap of barrier tape, or that every Piece fits. */
const Fit = ({ conflictCount }: FitProps) =>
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

/** Links to each of the Room's Furnishings and to the Room empty, the one shown marked as the current page. */
export const FurnishingList = ({ rows }: FurnishingRowsProps) => {
  const { setOpenMobile } = useSidebar('right')
  return (
    <nav aria-label={m.furnishings()}>
      <ul className="flex flex-col gap-1">
        {rows.map(({ slug, name, isChosen, conflictCount }) => (
          <li key={slug ?? ''}>
            {/* The focus ring lies outside the row, as in the dark theme it is too weak on the yellow. */}
            <Link
              from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
              to="."
              // Without `piece`, as its number names another Piece in another Furnishing.
              search={({ piece: _piece, ...previous }) => ({ ...previous, furnishing: slug })}
              // Current beside a `piece` too, which it does not carry, but not beside a `furnishing` it leaves out.
              activeOptions={{ explicitUndefined: true }}
              // On a narrow screen the list lies in a sheet over the view.
              onClick={() => setOpenMobile(false)}
              className="group/row flex min-h-9 items-start gap-2 rounded-md p-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-ruler-yellow aria-[current=page]:text-ruler-print"
            >
              <span className="min-w-0 flex-1">
                <span className={cn('block wrap-break-word', slug !== undefined && 'font-medium')}>{name}</span>
                {isChosen && <Chosen />}
              </span>
              {conflictCount !== undefined && <Fit conflictCount={conflictCount} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

interface DetailsLineProps {
  /** The Room's; none for a Room without a Furnishing, which has no line. */
  readonly rows: FurnishingRow[]
  /** The slug of the Furnishing shown; without it the Room is shown empty. */
  readonly shownSlug: string | undefined
  /** The box of the Piece picked. */
  readonly picked: PieceBox<SavedProduct> | undefined
}

/**
 * On a narrow screen, a button that opens the details. It reads the row of what the page shows and its place in the list,
 * or, with a Piece picked, that Piece. One height either way, so the view keeps its own.
 */
export const DetailsLine = ({ rows, shownSlug, picked }: DetailsLineProps) => {
  const { setOpenMobile } = useSidebar('right')
  const numberFormat = new Intl.NumberFormat(getLocale())
  const index = rows.findIndex(({ slug }) => slug === shownSlug)
  const row = rows[index]
  const conflictCount = picked ? picked.conflicts.length : row?.conflictCount
  return (
    row && (
      <Button
        variant="ghost"
        aria-haspopup="dialog"
        onClick={() => setOpenMobile(true)}
        className="h-14 w-full gap-3 rounded-none border-0 border-t border-border px-4 text-left font-normal focus-visible:ring-inset md:hidden"
      >
        <span className="min-w-0 flex-1">
          <span className={cn('flex', row.slug !== undefined && 'font-medium')}>
            <span className="truncate">{picked ? picked.product.name : row.name}</span>
            {/* Apart from the Name, so it stays where that is cut off. */}
            {picked && (
              <span className="shrink-0 whitespace-pre tabular-nums">{` ${pieceNumberOf(picked.piece)}`}</span>
            )}
          </span>
          <span className="flex gap-3 text-xs text-muted-foreground tabular-nums">
            {picked ? (
              productSizeOf(picked.product)
            ) : (
              <>
                {m.placeInList({ place: numberFormat.format(index + 1), count: numberFormat.format(rows.length) })}
                {row.isChosen && <Chosen />}
                <StillOpen rows={rows} />
              </>
            )}
          </span>
        </span>
        {conflictCount !== undefined && <Fit conflictCount={conflictCount} />}
        <ChevronUpIcon className="text-muted-foreground" />
      </Button>
    )
  )
}
