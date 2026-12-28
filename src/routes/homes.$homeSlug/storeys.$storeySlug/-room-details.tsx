import { SidebarContent, SidebarGroup, SidebarHeader } from '@/components/ui/sidebar.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import {
  finishDescriptionsOf,
  type FurnishingProduct,
  hasUnmeasuredPart,
  type PieceBox,
  type SavedFurnishing,
  type SavedProduct,
  type SavedRoom
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { ConflictList } from './-conflict-list.tsx'
import { floorAreaLabelOf } from './-floor-area.ts'

interface ProductListProps {
  /** At least one. */
  readonly products: FurnishingProduct<SavedProduct>[]
}

/**
 * The Products of a Furnishing, as a list to shop from: each Product's Name, after how many Pieces are it when they are
 * more than one, over its Brand when it has one, and beside them its width, depth and height in millimetres.
 */
const ProductList = ({ products }: ProductListProps) => {
  // Without a separator in a number of four digits, as a size in millimetres is written.
  const numberFormat = new Intl.NumberFormat(getLocale(), { useGrouping: 'min2' })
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
        {products.map(({ product: { id, name, brand, width, depth, height }, count }) => (
          <TableRow key={id}>
            <TableCell className="align-top whitespace-normal">
              {count > 1 && (
                <span className="text-muted-foreground">{m.pieceCount({ count: numberFormat.format(count) })} </span>
              )}
              {name}
              {brand !== undefined && <div className="text-muted-foreground">{brand}</div>}
            </TableCell>
            <TableCell className="text-right align-top tabular-nums">
              {m.productSize({
                width: numberFormat.format(width),
                depth: numberFormat.format(depth),
                height: numberFormat.format(height)
              })}
            </TableCell>
          </TableRow>
        ))}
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
  /** The one shown; without it the Room is shown empty. */
  readonly furnishing: SavedFurnishing | undefined
  /** The boxes of the Furnishing's Pieces. */
  readonly boxes: PieceBox<SavedProduct>[]
  /** The Furnishing's. */
  readonly products: FurnishingProduct<SavedProduct>[]
}

/**
 * What the right sidebar holds beside a Room, in 3D and on its Plan alike: headed by the Name of the Furnishing shown,
 * its Pieces that do not fit and its Products, and last the Room's own facts, under the Room's Name, which heads the
 * sidebar itself while the Room is shown empty.
 */
export const RoomDetails = ({ room, furnishing, boxes, products }: RoomDetailsProps) => (
  <>
    <SidebarHeader className="h-12 justify-center border-b px-4 text-sm font-semibold">
      {(furnishing ?? room).name}
    </SidebarHeader>
    <SidebarContent>
      {boxes.some(({ conflicts }) => conflicts.length > 0) && (
        <SidebarGroup>
          <ConflictList boxes={boxes} />
        </SidebarGroup>
      )}
      {products.length > 0 && (
        <SidebarGroup>
          <ProductList products={products} />
        </SidebarGroup>
      )}
      <SidebarGroup>
        <div className="flex flex-col gap-1 px-2 py-1 text-sm">
          {furnishing && <p className="font-semibold">{room.name}</p>}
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
