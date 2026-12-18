import { z } from 'zod'
import { fromFrameOf, isBelowFaces, isInside, type Point, type Point3, segmentsOf } from '../lib/geometry/index.ts'
import { nameSchema, slugOf } from './name.ts'
import type { RoomGeometry } from './room.ts'
import { millimetres, tolerance } from './tolerance.ts'

/** A size of a Product, saved in an integer column of its own. */
const size = z.int32().positive()

/**
 * A Product of a Home: its optional Brand, its box in millimetres, an optional colour as `#rrggbb` and an optional
 * model, the path of a GLB file relative to the Home's file. The scripts read the file, as the domain layer sees only
 * its path.
 */
export const productSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  // A letter or digit, as a Name needs, but no Name: many Products share one Brand.
  brand: z
    .string()
    .regex(/[\p{L}\p{N}]/u, 'brandMustContainLetterOrDigit')
    .optional(),
  width: size,
  depth: size,
  height: size,
  colour: z
    .string()
    .regex(/^#[\da-f]{6}$/i, 'colourMustBeHexTriplet')
    .optional(),
  model: z.string().optional()
})

export type Product = z.infer<typeof productSchema>

/** A saved Product, which always carries its id and slug, and in place of its model's path whether it has one. */
export interface SavedProduct extends Omit<Product, 'model'> {
  id: string
  slug: string
  hasModel: boolean
}

const notNegative = millimetres.nonnegative()

/**
 * A Piece: the Product it is, by Name, set out from an edge of its Room's Footprint by the edge index. Its back runs
 * along the edge from `offset` past the edge's first corner, `distance` in from the edge on the Room's side. It is
 * turned about its centre by `turn` degrees counterclockwise seen from above, its underside `elevation` above the Floor.
 */
const pieceSchema = z.strictObject({
  product: nameSchema,
  edge: z.int(),
  offset: notNegative,
  distance: notNegative.default(0),
  turn: z.number().default(0),
  elevation: notNegative.default(0)
})

export type Piece = z.infer<typeof pieceSchema>

export const furnishingSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  pieces: z.array(pieceSchema)
})

export type Furnishing = z.infer<typeof furnishingSchema>

/** A saved Furnishing, which always carries its id and slug. */
export interface SavedFurnishing extends Furnishing {
  id: string
  slug: string
}

/** The Product a Piece names, matched by Name, or undefined when its Home holds none. */
const productNamed = <TProduct extends Product>(products: TProduct[], name: string): TProduct | undefined =>
  products.find(({ name: other }) => slugOf(other) === slugOf(name))

/** A Product of a Furnishing, with how many of its Pieces are it. */
export interface FurnishingProduct<TProduct extends Product = Product> {
  product: TProduct
  pieces: number
}

/**
 * Each Product the Furnishing's Pieces are, once, in the order it first appears among them. A Piece naming no Product,
 * which its Home's schema rejects, counts for none.
 */
export const productsOf = <TProduct extends Product>(
  { pieces }: Furnishing,
  products: TProduct[]
): FurnishingProduct<TProduct>[] => {
  const counts = new Map<TProduct, number>()
  for (const piece of pieces) {
    const product = productNamed(products, piece.product)
    if (product) counts.set(product, (counts.get(product) ?? 0) + 1)
  }
  return [...counts].map(([product, count]) => ({ product, pieces: count }))
}

/** A Piece's box in place, with the Product it is. */
export interface PieceBox<TProduct extends Product = Product> {
  product: TProduct
  /**
   * The box seen from above, x and y as in the Footprint, counterclockwise from the end of its back nearer its edge's
   * first corner before it is turned.
   */
  corners: Point[]
  /** Its underside, up from the Floor. */
  bottom: number
  /** Its top, up from the Floor. */
  top: number
}

/**
 * The box of each Piece of the Furnishing in its Room. Unturned, its width runs along its edge and its depth away from
 * it, its back towards the edge, on the side the Room lies on: the left, as the Footprint runs counterclockwise.
 * A Piece naming no Product or no edge, which its Home's schema rejects, has none.
 */
export const boxesOf = <TProduct extends Product>(
  { footprint }: RoomGeometry,
  { pieces }: Furnishing,
  products: TProduct[]
): PieceBox<TProduct>[] =>
  pieces.flatMap(({ product: name, edge, offset, distance, turn, elevation }) => {
    const product = productNamed(products, name)
    const segment = segmentsOf(footprint)[edge]
    if (!product || !segment) return []
    const { width, depth, height } = product
    // In the edge's frame, how far along it and how far to its right.
    const toPlan = fromFrameOf(segment)
    const [near, far, back, front] = [offset, offset + width, -distance, -distance - depth]
    const unturned = (
      [
        [near, back],
        [far, back],
        [far, front],
        [near, front]
      ] satisfies Point[]
    ).map(toPlan)
    const [cx, cy] = toPlan([offset + width / 2, -distance - depth / 2])
    const radians = (turn * Math.PI) / 180
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
    const corners = unturned.map(([x, y]): Point => [
      cx + (x - cx) * cos - (y - cy) * sin,
      cy + (x - cx) * sin + (y - cy) * cos
    ])
    return [{ product, corners, bottom: elevation, top: elevation + height }]
  })

/** What a Piece runs into, as the message key a UI renders. */
export interface Conflict {
  message: 'pieceReachesOutOfFootprint' | 'pieceReachesAboveCeiling'
}

/**
 * What each Piece of the Furnishing runs into, in the order `boxesOf` gives their boxes, none for one that fits
 * (ADR 0004). Lies inside or fits: no point of its box lies more than the Tolerance outside the Footprint seen from
 * above, or above the Ceiling over it, which its top shows, as its sides are upright; where the Footprint is open to the
 * sky, nothing lies above it.
 */
export const conflictsOf = (room: RoomGeometry, furnishing: Furnishing, products: Product[]): Conflict[][] =>
  boxesOf(room, furnishing, products).map(({ corners, top }) => [
    ...(isInside(corners, [room.footprint], tolerance) ? [] : [{ message: 'pieceReachesOutOfFootprint' } as const]),
    ...(isBelowFaces(
      corners.map(([x, y]): Point3 => [x, y, top]),
      room.ceiling,
      tolerance
    )
      ? []
      : [{ message: 'pieceReachesAboveCeiling' } as const])
  ])
