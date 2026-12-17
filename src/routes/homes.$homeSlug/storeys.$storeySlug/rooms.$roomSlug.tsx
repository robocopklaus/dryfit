import { Edges } from '@react-three/drei'
import { Link, createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { Shape, Vector2 } from 'three'
import { z } from 'zod'
import { buttonVariants } from '@/components/ui/button.tsx'
import { boxesOf, type Conflict, conflictsOf, type PieceBox, type SavedFurnishing, surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/** The slug of the Furnishing shown; without it the page shows the Room empty. */
const searchSchema = z.object({ furnishing: z.string().optional() })

/** The colour of a box whose Product has none of its own. */
const neutralColour = '#737373'
/** The colour marking a Piece that does not fit. */
const conflictColour = '#dc2626'

interface FurnishingSwitchProps {
  /** At least one. */
  readonly furnishings: SavedFurnishing[]
}

/** Links to the Room empty and to each of its Furnishings, the one shown marked as the current page. */
const FurnishingSwitch = ({ furnishings }: FurnishingSwitchProps) => (
  <nav aria-label={m.furnishing()} className="flex w-fit flex-col gap-1 rounded-lg border bg-background p-1">
    {[{ slug: undefined, label: m.emptyRoom() }, ...furnishings.map(({ slug, name }) => ({ slug, label: name }))].map(
      ({ slug, label }) => (
        <Link
          key={slug ?? ''}
          from={Route.fullPath}
          to="."
          search={{ furnishing: slug }}
          activeOptions={{ exact: true }}
          className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'justify-start' })}
          activeProps={{ className: 'bg-muted' }}
        >
          {label}
        </Link>
      )
    )}
  </nav>
)

interface PieceBoxesProps {
  readonly boxes: PieceBox[]
  /** What each Piece runs into, in the order of the boxes. */
  readonly conflicts: Conflict[][]
}

/**
 * Each Piece as its box, raised from its corners seen from above, in its Product's colour, one that does not fit glowing
 * and edged in red.
 */
const PieceBoxes = ({ boxes, conflicts }: PieceBoxesProps) =>
  boxes.map(({ product, corners, bottom, top }, i) => {
    const isFitting = (conflicts[i] ?? []).length === 0
    return (
      <mesh key={i} position={[0, 0, bottom]}>
        <extrudeGeometry
          args={[new Shape(corners.map(([x, y]) => new Vector2(x, y))), { depth: top - bottom, bevelEnabled: false }]}
        />
        {/* Pushed back as the surfaces are, so the edges on top of it do not flicker. */}
        <meshStandardMaterial
          color={product.colour ?? neutralColour}
          emissive={isFitting ? '#000000' : conflictColour}
          emissiveIntensity={0.5}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
        <Edges color={isFitting ? '#262626' : conflictColour} lineWidth={isFitting ? 1 : 3} />
      </mesh>
    )
  })

interface ConflictListProps {
  readonly boxes: PieceBox[]
  /** What each Piece runs into, in the order of the boxes; at least one runs into something. */
  readonly conflicts: Conflict[][]
}

/** Each Piece that does not fit, by its Product's Name, with what it runs into. */
const ConflictList = ({ boxes, conflicts }: ConflictListProps) => (
  <section
    aria-labelledby="conflicts"
    className="flex max-w-xs flex-col gap-1 rounded-lg border bg-background p-3 text-sm"
  >
    <h2 id="conflicts" className="font-medium text-destructive">
      {m.doesNotFit()}
    </h2>
    <ul className="flex flex-col gap-1">
      {boxes.flatMap(({ product }, i) =>
        (conflicts[i] ?? []).map(({ message }) => (
          <li key={`${i}-${message}`}>{m[message]({ product: product.name })}</li>
        ))
      )}
    </ul>
  </section>
)

/**
 * The Room in 3D, empty or holding the Pieces of the Furnishing `furnishing` names, with a switch between them and a list
 * of the Pieces that do not fit.
 */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { furnishing: slug } = Route.useSearch()
  const furnishing = room.furnishings.find(other => other.slug === slug)
  const boxes = furnishing ? boxesOf(room, furnishing, home.products) : []
  const conflicts = furnishing ? conflictsOf(room, furnishing, home.products) : []
  return (
    <PlacePage
      heading={room.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} room={room} />}
      view={
        <SurfacesView surfaces={surfacesOf(room)}>
          <PieceBoxes boxes={boxes} conflicts={conflicts} />
        </SurfacesView>
      }
    >
      {room.furnishings.length > 0 && <FurnishingSwitch furnishings={room.furnishings} />}
      {conflicts.some(pieceConflicts => pieceConflicts.length > 0) && (
        <ConflictList boxes={boxes} conflicts={conflicts} />
      )}
    </PlacePage>
  )
}

/** Picks the Room out of its Storey, so a Room of another Storey is not found. */
export const Route = createFileRoute('/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug')({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { furnishing } }) => ({ furnishing }),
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
