import { cn } from 'cn'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import type { Conflict, Fixture, Opening, PieceBox, SavedProduct } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { listedPieceLinkStyle, PieceLink } from './-piece-link.tsx'
import { pieceNumberOf } from './-piece-text.ts'

/** The name of each kind of Fixture, as a conflict names the one a Piece or its Clearance runs into. */
const fixtureKindNames: Record<Fixture['kind'], () => string> = {
  chimney: m.chimney,
  column: m.column,
  stair: m.stair,
  beam: m.beam,
  plinth: m.plinth
}

/** The name of each kind of Opening, as a conflict names the one a Piece blocks. */
const openingKindNames: Record<Opening['kind'], () => string> = {
  door: m.door,
  passage: m.passage,
  window: m.window
}

/**
 * What the Piece of the Product runs into or blocks, or its Clearance runs into, a Fixture or an Opening by its kind
 * and a Piece by its Product's Name, each with its number counted from 1 among the Room's Fixtures or Openings or the
 * Furnishing's Pieces.
 */
const describeConflict = (product: string, conflict: Conflict, numberFormat: Intl.NumberFormat): string => {
  switch (conflict.message) {
    case 'pieceRunsIntoFixture':
    case 'pieceIsBlockedByFixture':
      return m[conflict.message]({
        product,
        fixture: fixtureKindNames[conflict.kind](),
        number: numberFormat.format(conflict.fixture + 1)
      })
    case 'pieceRunsIntoPiece':
    case 'pieceIsBlockedByPiece':
      return m[conflict.message]({
        product,
        other: conflict.product,
        number: pieceNumberOf(conflict.piece)
      })
    case 'pieceBlocksOpening':
      return m.pieceBlocksOpening({
        product,
        opening: openingKindNames[conflict.kind](),
        number: numberFormat.format(conflict.opening + 1)
      })
    default:
      return m[conflict.message]({ product })
  }
}

interface ConflictListProps {
  readonly boxes: PieceBox<SavedProduct>[]
  /** The one of the boxes whose Piece is picked. */
  readonly picked: PieceBox | undefined
}

/** Each Piece that does not fit, by its Product's Name, with what it runs into or blocks or its Clearance runs into. */
export const ConflictList = ({ boxes, picked }: ConflictListProps) => {
  const numberFormat = new Intl.NumberFormat(getLocale())
  return (
    <Alert>
      <AlertTitle>{m.doesNotFit()}</AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-1">
          {boxes.flatMap(box =>
            box.conflicts.map((conflict, i) => (
              <li key={`${box.piece}-${i}`}>
                <PieceLink
                  piece={box.piece}
                  isPicked={box === picked}
                  className={cn(listedPieceLinkStyle, 'block rounded-md px-2 py-1 hover:bg-muted')}
                >
                  {describeConflict(box.product.name, conflict, numberFormat)}
                </PieceLink>
              </li>
            ))
          )}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
