import { Edges } from '@react-three/drei'
import { Link, createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { Shape, Vector2 } from 'three'
import { z } from 'zod'
import { buttonVariants } from '@/components/ui/button.tsx'
import { boxesOf, type PieceBox, type SavedFurnishing, surfacesOf } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { PlaceBreadcrumb } from './-place-breadcrumb.tsx'
import { PlacePage } from '../-place-page.tsx'
import { SurfacesView } from '../-surfaces-view.tsx'

const homeRoute = getRouteApi('/homes/$homeSlug')
const storeyRoute = getRouteApi('/homes/$homeSlug/storeys/$storeySlug')

/**
 * The slug of the Furnishing shown; without it the page shows the Room empty. The router reads a slug of digits, such
 * as `2024`, as a number, so it is read back as a string.
 */
const searchSchema = z.object({ furnishing: z.coerce.string().optional() })

/** The colour of a box whose Product has none of its own. */
const neutralColour = '#737373'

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
}

/** Each Piece as its box, raised from its corners seen from above, in its Product's colour. */
const PieceBoxes = ({ boxes }: PieceBoxesProps) =>
  boxes.map(({ product, corners, bottom, top }, i) => (
    <mesh key={i} position={[0, 0, bottom]}>
      <extrudeGeometry
        args={[new Shape(corners.map(([x, y]) => new Vector2(x, y))), { depth: top - bottom, bevelEnabled: false }]}
      />
      {/* Pushed back as the surfaces are, so the edges on top of it do not flicker. */}
      <meshStandardMaterial
        color={product.colour ?? neutralColour}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
      <Edges color="#262626" />
    </mesh>
  ))

/** The Room in 3D, empty or holding the Pieces of the Furnishing `furnishing` names, with a switch between them. */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { furnishing: slug } = Route.useSearch()
  const furnishing = room.furnishings.find(other => other.slug === slug)
  return (
    <PlacePage
      heading={room.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} room={room} />}
      view={
        <SurfacesView surfaces={surfacesOf(room)}>
          {furnishing && <PieceBoxes boxes={boxesOf(room, furnishing, home.products)} />}
        </SurfacesView>
      }
    >
      {room.furnishings.length > 0 && <FurnishingSwitch furnishings={room.furnishings} />}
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
