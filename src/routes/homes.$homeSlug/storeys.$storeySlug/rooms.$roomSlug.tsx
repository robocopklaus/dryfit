import { Edges } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { Link, createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router'
import { Suspense, useMemo } from 'react'
import { Box3, Shape, Vector2 } from 'three'
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.tsx'
import { buttonVariants } from '@/components/ui/button.tsx'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table.tsx'
import {
  boxesOf,
  type Conflict,
  conflictsOf,
  type FurnishingProduct,
  type PieceBox,
  productsOf,
  type SavedFurnishing,
  type SavedProduct,
  surfacesOf
} from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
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

interface PiecesProps {
  readonly boxes: PieceBox<SavedProduct>[]
  /** What each Piece runs into, in the order of the boxes, as `conflictsOf` gives it. */
  readonly conflicts: Conflict[][]
}

interface PieceBoxMeshProps {
  readonly box: PieceBox
  readonly isFitting: boolean
  /** Whether its faces show, or only its edges, as around a model. */
  readonly isFilled: boolean
}

/**
 * A Piece's box, raised from its corners seen from above, in its Product's colour, one that does not fit glowing and
 * edged in red.
 */
const PieceBoxMesh = ({ box: { product, corners, bottom, top }, isFitting, isFilled }: PieceBoxMeshProps) => (
  <mesh position={[0, 0, bottom]}>
    <extrudeGeometry
      args={[new Shape(corners.map(([x, y]) => new Vector2(x, y))), { depth: top - bottom, bevelEnabled: false }]}
    />
    {/* Pushed back as the surfaces are, so the edges on top of it do not flicker. */}
    <meshStandardMaterial
      visible={isFilled}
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

/**
 * Decodes a model's Draco geometry with the decoder in the `three` package, which the page serves from its own origin,
 * as the build takes in each file `DRACO_GLTF_CONFIG` names.
 */
const dracoLoader = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)

interface PieceModelProps {
  /** Where the model loads from. */
  readonly url: string
  readonly box: PieceBox
}

/**
 * The model in the Piece's box, unscaled, glTF's metres made millimetres: its bounds centred on the box seen from above,
 * its bottom on the box's bottom, glTF's y up and its front, towards +z, away from the Piece's edge, so its +x, on its
 * right seen from the front, runs along the box's back towards the edge's first corner.
 */
const PieceModel = ({ url, box: { corners, bottom } }: PieceModelProps) => {
  // Without meshopt, which no model we know needs.
  const { scene } = useLoader(GLTFLoader, url, loader => loader.setDRACOLoader(dracoLoader))
  // A copy for each Piece, as an object stands in one place only, and several Pieces may be the same Product, with the
  // offset that puts its bounds' centre seen from above and its bottom at the origin. The bounds are measured before
  // the copy stands anywhere: three measures them in the world, which would add where it stands once it does.
  const [model, offset] = useMemo(() => {
    const copy = scene.clone()
    const { min, max } = new Box3().setFromObject(copy)
    return [copy, [-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2] satisfies Point3] as const
  }, [scene])
  const [[nearX, nearY] = [0, 0], [farX, farY] = [0, 0]] = corners
  const centre = [0, 1].map(axis => corners.reduce((sum, corner) => sum + (corner[axis] ?? 0), 0) / corners.length)
  return (
    <group
      position={[centre[0] ?? 0, centre[1] ?? 0, bottom]}
      rotation-z={Math.atan2(farY - nearY, farX - nearX) + Math.PI}
    >
      <group rotation-x={Math.PI / 2} scale={1000}>
        <group position={offset}>
          <primitive object={model} />
        </group>
      </group>
    </group>
  )
}

interface PiecesWithHomeProps extends PiecesProps {
  /** The slug of the Home whose Products the Pieces are. */
  readonly homeSlug: string
}

/**
 * Each Piece as its Product's model, its box showing while the model loads, or as its box for a Product without one.
 * One that does not fit is marked in red: its box glows, and a model's box shows its edges.
 */
const Pieces = ({ homeSlug, boxes, conflicts }: PiecesWithHomeProps) =>
  boxes.map((box, i) => {
    const isFitting = (conflicts[i] ?? []).length === 0
    const filledBox = <PieceBoxMesh key={i} box={box} isFitting={isFitting} isFilled />
    if (!box.product.hasModel) return filledBox
    return (
      <group key={i}>
        <Suspense fallback={filledBox}>
          <PieceModel url={`/homes/${homeSlug}/products/${box.product.slug}/model`} box={box} />
        </Suspense>
        {!isFitting && <PieceBoxMesh box={box} isFitting={false} isFilled={false} />}
      </group>
    )
  })

/** Each Piece that does not fit, by its Product's Name, with what it runs into. */
const ConflictList = ({ boxes, conflicts }: PiecesProps) => (
  <Alert variant="destructive" className="max-w-xs bg-background">
    <AlertTitle>{m.doesNotFit()}</AlertTitle>
    <AlertDescription>
      <ul>
        {boxes.flatMap(({ product }, i) =>
          (conflicts[i] ?? []).map(({ message }) => (
            <li key={`${i}-${message}`}>{m[message]({ product: product.name })}</li>
          ))
        )}
      </ul>
    </AlertDescription>
  </Alert>
)

interface ProductListProps {
  /** At least one. */
  readonly products: FurnishingProduct<SavedProduct>[]
}

/**
 * The Products of a Furnishing, as a list to shop from: each Product's Name, after how many Pieces are it when they are
 * more than one, its Brand when it has one, and its width, depth and height in millimetres.
 */
const ProductList = ({ products }: ProductListProps) => {
  // Without a separator in a number of four digits, as a size in millimetres is written.
  const numberFormat = new Intl.NumberFormat(getLocale(), { useGrouping: 'min2' })
  return (
    <Table>
      <TableCaption className="mt-0 mb-2 caption-top text-left">{m.products()}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{m.product()}</TableHead>
          <TableHead>{m.brand()}</TableHead>
          <TableHead className="text-right">{m.productSizeHeading()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map(({ product: { id, name, brand, width, depth, height }, count }) => (
          <TableRow key={id}>
            <TableCell>
              {count > 1 && (
                <span className="text-muted-foreground">{m.pieceCount({ count: numberFormat.format(count) })} </span>
              )}
              {name}
            </TableCell>
            <TableCell>{brand}</TableCell>
            <TableCell className="text-right tabular-nums">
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
 * The Room in 3D, empty or holding the Pieces of the Furnishing `furnishing` names, with a switch between them and a list
 * of the Pieces that do not fit, and below the 3D view the Products of the Furnishing shown.
 */
const RoomPage = () => {
  const home = homeRoute.useLoaderData()
  const storey = storeyRoute.useLoaderData()
  const room = Route.useLoaderData()
  const { furnishing: slug } = Route.useSearch()
  const furnishing = room.furnishings.find(other => other.slug === slug)
  const boxes = furnishing ? boxesOf(room, furnishing, home.products) : []
  const conflicts = furnishing ? conflictsOf(room, furnishing, home.products) : []
  const products = furnishing ? productsOf(furnishing, home.products) : []
  return (
    <PlacePage
      heading={room.name}
      breadcrumb={<PlaceBreadcrumb home={home} storey={storey} room={room} />}
      view={
        <SurfacesView surfaces={surfacesOf(room)}>
          <Pieces homeSlug={home.slug} boxes={boxes} conflicts={conflicts} />
        </SurfacesView>
      }
      below={products.length > 0 && <ProductList products={products} />}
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
