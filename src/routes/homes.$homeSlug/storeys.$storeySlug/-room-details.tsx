import { Fragment } from 'react'
import { cn } from 'cn'
import { SidebarContent, SidebarGroup, SidebarHeader } from '@/components/ui/sidebar.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import {
  finishDescriptionsOf,
  hasUnmeasuredPart,
  type PieceBox,
  type SavedProduct,
  type SavedRoom
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { ConflictList } from './-conflict-list.tsx'
import { floorAreaLabelOf } from './-floor-area.ts'
import { FurnishingList, type FurnishingRow, StillOpen } from './-furnishing-list.tsx'
import { listedPieceLinkStyle, PieceLink } from './-piece-link.tsx'
import { numberedPieceOf, pieceNumberOf, productSizeOf } from './-piece-text.ts'

interface ProductListProps {
  /** The boxes of the Furnishing's Pieces, at least one. */
  readonly boxes: PieceBox<SavedProduct>[]
  /** The one of the boxes whose Piece is picked. */
  readonly picked: PieceBox | undefined
}

/**
 * The Products of a Furnishing, as a list to shop from: each Product's Name, after how many Pieces are it when they are
 * more than one, over its Brand when it has one, and beside them its width, depth and height in millimetres. With
 * several Pieces, the number of each is its link.
 */
const ProductList = ({ boxes, picked }: ProductListProps) => {
  const products = [...new Set(boxes.map(({ product }) => product))]
  const numberFormat = new Intl.NumberFormat(getLocale())
  return (
    <Table className="text-xs">
      <TableCaption className="mt-0 mb-2 caption-top text-left">{m.products()}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{m.product()}</TableHead>
          <TableHead className="text-right whitespace-normal">{m.productSizeHeading()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map(product => {
          const pieces = boxes.filter(box => box.product === product).map(({ piece }) => piece)
          const hasSeveral = pieces.length > 1
          return (
            <TableRow key={product.slug}>
              <TableCell className="align-top whitespace-normal">
                {hasSeveral && (
                  <>
                    <span className="text-muted-foreground">
                      {m.pieceCount({ count: numberFormat.format(pieces.length) })}{' '}
                    </span>
                    {product.name}{' '}
                  </>
                )}
                {/* Together on a line of their own before they break among themselves, a finger's height apart. */}
                <span className={cn('inline-block', hasSeveral && 'leading-6')}>
                  {pieces.map((piece, i) => (
                    <Fragment key={piece}>
                      {i > 0 && (
                        <>
                          <span aria-hidden>{'·'}</span>
                          <wbr />
                        </>
                      )}
                      <PieceLink
                        piece={piece}
                        isPicked={piece === picked?.piece}
                        label={hasSeveral ? numberedPieceOf(product.name, piece) : undefined}
                        // The yellow reaches past a Name, as one box around all its lines; a number is wide enough for a
                        // finger.
                        className={cn(
                          listedPieceLinkStyle,
                          'rounded-sm underline underline-offset-4',
                          hasSeveral ? 'px-2 py-1 tabular-nums' : '-mx-1 -my-0.75 block px-1 py-0.75'
                        )}
                      >
                        {hasSeveral ? pieceNumberOf(piece) : product.name}
                      </PieceLink>
                    </Fragment>
                  ))}
                </span>
                {product.brand !== undefined && <div className="text-muted-foreground">{product.brand}</div>}
              </TableCell>
              <TableCell className="text-right align-top tabular-nums">{productSizeOf(product)}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

/** What the Room's Finishes are called, a line for each kind of surface that has any to name. */
const finishLinesOf = (room: SavedRoom): string[] => {
  const { floor, walls, ceiling, fixtures } = finishDescriptionsOf(room)
  const lines = [
    { message: m.floorFinish, descriptions: floor },
    { message: m.wallFinish, descriptions: walls },
    { message: m.ceilingFinish, descriptions: ceiling },
    { message: m.fixtureFinish, descriptions: fixtures }
  ]
  return lines
    .filter(({ descriptions }) => descriptions.length > 0)
    .map(({ message, descriptions }) => message({ description: descriptions.join(', ') }))
}

interface RoomDetailsProps {
  readonly room: SavedRoom
  /** The Room's; none for a Room without a Furnishing. */
  readonly rows: FurnishingRow[]
  /** The boxes of the Pieces of the Furnishing shown; none while the Room is shown empty. */
  readonly boxes: PieceBox<SavedProduct>[]
  /** The one of the boxes whose Piece is picked. */
  readonly picked: PieceBox<SavedProduct> | undefined
}

/** What the right sidebar holds beside a Room, the same in 3D and on its Plan. */
export const RoomDetails = ({ room, rows, boxes, picked }: RoomDetailsProps) => (
  <>
    <SidebarHeader className="h-12 shrink-0 flex-row items-center justify-between border-b px-4 text-sm font-semibold">
      {rows.length > 0 ? (
        <>
          {m.furnishings()}
          <StillOpen rows={rows} />
        </>
      ) : (
        room.name
      )}
    </SidebarHeader>
    <SidebarContent>
      {rows.length > 0 && (
        <SidebarGroup>
          <FurnishingList rows={rows} />
        </SidebarGroup>
      )}
      {picked && (
        <SidebarGroup>
          <div className="px-2 py-1 text-sm">
            <p className="font-semibold tabular-nums">{numberedPieceOf(picked.product.name, picked.piece)}</p>
            <p className="tabular-nums">{productSizeOf(picked.product)}</p>
          </div>
        </SidebarGroup>
      )}
      {boxes.some(({ conflicts }) => conflicts.length > 0) && (
        <SidebarGroup>
          <ConflictList boxes={boxes} picked={picked} />
        </SidebarGroup>
      )}
      {boxes.length > 0 && (
        <SidebarGroup>
          <ProductList boxes={boxes} picked={picked} />
        </SidebarGroup>
      )}
      <SidebarGroup>
        <div className="flex flex-col gap-1 px-2 py-1 text-sm">
          {/* Without a Furnishing, the Room's Name heads the sidebar. */}
          {rows.length > 0 && <p className="font-semibold">{room.name}</p>}
          <p className="tabular-nums">{floorAreaLabelOf(room)}</p>
          {finishLinesOf(room).map(line => (
            <p key={line}>{line}</p>
          ))}
          {hasUnmeasuredPart(room) && <p>{m.unmeasuredLegend()}</p>}
        </div>
      </SidebarGroup>
    </SidebarContent>
  </>
)
