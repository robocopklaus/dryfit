import { Link, createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { SidebarContent, SidebarGroup, SidebarHeader } from '@/components/ui/sidebar.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import {
  boxesOf,
  type Conflict,
  type Fixture,
  type FurnishingProduct,
  type PieceBox,
  productsOf,
  type SavedFurnishing,
  type SavedProduct,
  surfacesOf
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'
import { SwitchTrack } from '../-switch-track.tsx'
import { Pieces } from '../-pieces.tsx'
import { XrPrototype, variants } from './-xr-prototype.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/** The slug of the Furnishing shown; without it the page shows the Room empty. */
const searchSchema = z.object({
  furnishing: z.string().optional(),
  variant: z.enum(variants).optional().catch(undefined)
})

interface FurnishingSwitchProps {
  /** At least one. */
  readonly furnishings: SavedFurnishing[]
}

/** Links to the Room empty and to each of its Furnishings, the one shown marked as the current page. */
const FurnishingSwitch = ({ furnishings }: FurnishingSwitchProps) => (
  <SwitchTrack label={m.furnishing()}>
    {[{ slug: undefined, label: m.empty() }, ...furnishings.map(({ slug, name }) => ({ slug, label: name }))].map(
      ({ slug, label }) => (
        <Link
          key={slug ?? ''}
          from={Route.fullPath}
          to="."
          search={{ furnishing: slug }}
          activeOptions={{ exact: true }}
          className={buttonVariants({ variant: 'switch', size: 'sm' })}
        >
          {label}
        </Link>
      )
    )}
  </SwitchTrack>
)

/** The name of each kind of Fixture, as a conflict names what a Piece runs into. */
const fixtureKindNames: Record<Fixture['kind'], () => string> = {
  chimney: m.chimney,
  column: m.column,
  stair: m.stair,
  beam: m.beam,
  plinth: m.plinth
}

/**
 * What the Piece of the Product runs into, a Fixture by its kind and a Piece by its Product's Name, each with its number
 * counted from 1 among the Room's Fixtures or the Furnishing's Pieces.
 */
const describeConflict = (product: string, conflict: Conflict, numberFormat: Intl.NumberFormat): string => {
  switch (conflict.message) {
    case 'pieceRunsIntoFixture':
      return m.pieceRunsIntoFixture({
        product,
        fixture: fixtureKindNames[conflict.kind](),
        number: numberFormat.format(conflict.fixture + 1)
      })
    case 'pieceRunsIntoPiece':
      return m.pieceRunsIntoPiece({
        product,
        other: conflict.product,
        number: numberFormat.format(conflict.piece + 1)
      })
    default:
      return m[conflict.message]({ product })
  }
}

interface ConflictListProps {
  readonly boxes: PieceBox<SavedProduct>[]
}

/** Each Piece that does not fit, by its Product's Name, with what it runs into. */
const ConflictList = ({ boxes }: ConflictListProps) => {
  const numberFormat = new Intl.NumberFormat(getLocale())
  return (
    <Alert variant="destructive">
      <AlertTitle>{m.doesNotFit()}</AlertTitle>
      <AlertDescription>
        <ul>
          {boxes.flatMap(({ product, conflicts }, i) =>
            conflicts.map((conflict, j) => (
              <li key={`${i}-${j}`}>{describeConflict(product.name, conflict, numberFormat)}</li>
            ))
          )}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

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

/**
 * The Room in 3D, empty or holding the Pieces of the Furnishing `furnishing` names, with a switch between them, and
 * beside the 3D view, while it shows a Furnishing, the Furnishing's Name over the Pieces that do not fit and its Products.
 */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { furnishing: slug, variant = 'A' } = Route.useSearch()
  const furnishing = room.furnishings.find(other => other.slug === slug)
  const boxes = furnishing ? boxesOf(room, furnishing, home.products) : []
  const products = furnishing ? productsOf(furnishing, home.products) : []
  return (
    <PlacePage
      home={home}
      storey={storey}
      room={room}
      view={
        <SurfacesView surfaces={surfacesOf(room)}>
          <Pieces homeSlug={home.slug} boxes={boxes} />
        </SurfacesView>
      }
      switches={room.furnishings.length > 0 && <FurnishingSwitch furnishings={room.furnishings} />}
      details={
        furnishing && (
          <>
            <SidebarHeader className="h-12 justify-center border-b px-4 text-sm font-semibold">
              {furnishing.name}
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
            </SidebarContent>
          </>
        )
      }
    >
      {/* PROTOTYPE, throw away: the mixed reality prototype, in development only. */}
      {import.meta.env.DEV && (
        <XrPrototype
          variant={variant}
          homeSlug={home.slug}
          footprint={room.footprint}
          isFootprintMeasured={room.isFootprintMeasured !== false}
          furnishings={[
            { slug: undefined, name: 'Leer', boxes: [] },
            ...room.furnishings.map(other => ({
              slug: other.slug,
              name: other.name,
              boxes: boxesOf(room, other, home.products)
            }))
          ]}
          initialIndex={furnishing ? room.furnishings.indexOf(furnishing) + 1 : 0}
        />
      )}
    </PlacePage>
  )
}

/** Picks the Room out of its Storey, so a Room of another Storey is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { furnishing } }) => ({ furnishing }),
  /** Each Room mounts its page anew, so its right sidebar opens again; a switch of its Furnishings leaves it alone. */
  remountDeps: ({ params }) => params,
  /**
   * A `furnishing` naming no Furnishing of the Room is dropped from the URL, as the page shows the Room empty then, and
   * its link to the Room empty is marked as the current page.
   */
  loader: async ({ params, deps: { furnishing }, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    const room = storey?.rooms.find(({ slug }) => slug === params.roomSlug)
    if (!room) throw notFound()
    if (furnishing !== undefined && !room.furnishings.some(({ slug }) => slug === furnishing))
      redirect({ to: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug', params, throw: true })
    return room
  },
  component: RoomPage
})
