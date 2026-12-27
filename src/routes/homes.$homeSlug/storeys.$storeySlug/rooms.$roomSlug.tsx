import { useCallback } from 'react'
import { Link, createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { buttonVariants } from '@/components/ui/button.tsx'
import { SidebarContent, SidebarGroup, SidebarHeader } from '@/components/ui/sidebar.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import {
  boxesOf,
  distancesOf,
  finishDescriptionsOf,
  type FurnishingProduct,
  productsOf,
  type SavedFurnishing,
  type SavedProduct,
  type SavedRoom,
  surfacesOf
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { ConflictList } from './-conflict-list.tsx'
import {
  choicesOf,
  PrototypeDetails,
  PrototypePhoneBar,
  type PrototypeProps,
  PrototypeSwitcher,
  type Variant
} from './-prototype-furnishing-list.tsx'
import { PlanView } from './-plan-view.tsx'
import { ViewSwitch } from './-view-switch.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'
import { SwitchTrack } from '../-switch-track.tsx'
import { Pieces } from '../-pieces.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/**
 * `view` `plan` shows the Room's Plan; without it, or with any other value, the page shows the Room in 3D.
 * `furnishing` is the slug of the Furnishing shown; without it the page shows the Room empty.
 * `piece` is the number of the Piece picked on the Plan, counted from 1 among the Furnishing's; without it none is.
 */
const searchSchema = z.object({
  view: z.literal('plan').optional().catch(undefined),
  furnishing: z.string().optional(),
  piece: z.string().optional()
})

interface FurnishingSwitchProps {
  /** At least one. */
  readonly furnishings: SavedFurnishing[]
}

/**
 * Links to the Room empty and to each of its Furnishings, the one shown marked as the current page, keeping `view` but
 * not `piece`, as the number names another Piece in another Furnishing.
 */
const FurnishingSwitch = ({ furnishings }: FurnishingSwitchProps) => (
  <SwitchTrack label={m.furnishing()}>
    {[{ slug: undefined, label: m.empty() }, ...furnishings.map(({ slug, name }) => ({ slug, label: name }))].map(
      ({ slug, label }) => (
        <Link
          key={slug ?? ''}
          from={Route.fullPath}
          to="."
          search={({ piece: _piece, ...previous }) => ({ ...previous, furnishing: slug })}
          // Current beside a `piece` too, which it does not carry, but not beside a `furnishing` it leaves out.
          activeOptions={{ explicitUndefined: true }}
          className={buttonVariants({ variant: 'switch', size: 'sm' })}
        >
          {label}
        </Link>
      )
    )}
  </SwitchTrack>
)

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

/**
 * The Room in 3D, over it what its Finishes are called, or as its Plan, which itself says what the Floor's is called, and empty or holding
 * the Pieces of the Furnishing `furnishing` names, with a switch for each choice; and beside it, while it shows a
 * Furnishing, the Furnishing's Name over the Pieces that do not fit and its Products.
 */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { view, furnishing: slug, piece, variant = 'today' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const switchVariant = useCallback(
    (next: Variant) => void navigate({ search: previous => ({ ...previous, variant: next }), replace: true }),
    [navigate]
  )
  const furnishing = room.furnishings.find(other => other.slug === slug)
  const boxes = furnishing ? boxesOf(room, furnishing, home.products) : []
  const products = furnishing ? productsOf(furnishing, home.products) : []
  // None for a Piece without a box, which its Home's schema rejects, though the URL may name it.
  const picked = boxes.find(box => String(box.piece + 1) === piece)
  const finishLines = view === 'plan' || variant !== 'today' ? [] : finishLinesOf(room)
  const furnishingDetails = furnishing && (
    <>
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
    </>
  )
  const prototype: PrototypeProps | undefined =
    variant === 'today'
      ? undefined
      : {
          variant,
          room,
          choices: choicesOf(home, room),
          shown: furnishing?.slug,
          picked,
          finishLines: finishLinesOf(room),
          furnishingDetails
        }
  return (
    <PlacePage
      home={home}
      storey={storey}
      room={room}
      view={
        view === 'plan' ? (
          <PlanView
            homeSlug={home.slug}
            storey={storey}
            roomAlone={room}
            boxes={boxes}
            picked={picked}
            distances={furnishing && picked ? distancesOf(room, furnishing, home.products, picked.piece) : undefined}
          />
        ) : (
          <SurfacesView surfaces={surfacesOf(room)}>
            <Pieces homeSlug={home.slug} boxes={boxes} />
          </SurfacesView>
        )
      }
      switches={
        <>
          <ViewSwitch from={Route.fullPath} />
          {!prototype && room.furnishings.length > 0 && <FurnishingSwitch furnishings={room.furnishings} />}
        </>
      }
      details={
        prototype ? (
          <PrototypeDetails {...prototype} />
        ) : (
          furnishing && (
            <>
              <SidebarHeader className="h-12 justify-center border-b px-4 text-sm font-semibold">
                {furnishing.name}
              </SidebarHeader>
              <SidebarContent>{furnishingDetails}</SidebarContent>
            </>
          )
        )
      }
      isDetailsWideOnly={variant === 'panel'}
      below={
        <>
          {prototype && <PrototypePhoneBar {...prototype} />}
          <PrototypeSwitcher variant={variant} onSwitch={switchVariant} />
        </>
      }
    >
      {finishLines.length > 0 && (
        <div className="text-sm">
          {finishLines.map(line => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
    </PlacePage>
  )
}

/** Picks the Room out of its Storey, so a Room of another Storey is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { view, furnishing, piece } }) => ({ view, furnishing, piece }),
  /**
   * Each Room mounts its page anew, so its right sidebar opens again; a switch of its view or its
   * Furnishings leaves it alone.
   */
  remountDeps: ({ params }) => params,
  /**
   * A `furnishing` naming no Furnishing of the Room is dropped from the URL, as the page shows the Room empty then, and
   * its link to the Room empty is marked as the current page; so is a `piece` naming none of the Furnishing's Pieces, or
   * one where the page shows no Plan or no Furnishing.
   */
  loader: async ({ params, deps: { view, furnishing, piece }, parentMatchPromise }) => {
    const { loaderData: storey } = await parentMatchPromise
    const room = storey?.rooms.find(({ slug }) => slug === params.roomSlug)
    if (!room) throw notFound()
    const shown = room.furnishings.find(({ slug }) => slug === furnishing)
    const pickable = view === 'plan' && shown ? shown.pieces.map((_, i) => String(i + 1)) : []
    const picked = pickable.find(number => number === piece)
    if (furnishing !== shown?.slug || piece !== picked)
      redirect({
        to: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug',
        params,
        search: previous => ({ ...previous, furnishing: shown?.slug, piece: picked }),
        throw: true
      })
    return room
  },
  component: RoomPage
})
