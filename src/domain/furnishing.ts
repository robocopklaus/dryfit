import { z } from 'zod'
import { hasThickOverlapWith, isBelowFaces, isInside, isReachingInto, type Point3 } from '../lib/geometry/index.ts'
import { clearanceOf, type OpeningWithClearance } from './clearance.ts'
import type { Fixture } from './fixture.ts'
import { nameSchema } from './name.ts'
import { type BoxInPlace, boxInPlaceOf, pieceSchema } from './piece.ts'
import { type Product, productNamed } from './product.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'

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

/** A Product of a Furnishing, with how many of its Pieces are it. */
export interface FurnishingProduct<TProduct extends Product = Product> {
  product: TProduct
  count: number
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
  return [...counts].map(([product, count]) => ({ product, count }))
}

/** A box in place, with the index of its Piece among the Pieces of its Furnishing, as a Piece may have no box. */
interface IndexedBox<TProduct extends Product> {
  piece: number
  box: BoxInPlace<TProduct>
}

/** The box of each Piece of the Furnishing in its Room, as `boxesOf` gives it, without what it runs into or blocks. */
const boxesInPlaceOf = <TProduct extends Product>(
  room: RoomGeometry,
  { pieces }: Furnishing,
  products: TProduct[]
): IndexedBox<TProduct>[] =>
  pieces.flatMap((placed, piece) => {
    const product = productNamed(products, placed.product)
    const box = product && boxInPlaceOf(room, placed, product)
    return box ? [{ piece, box }] : []
  })

/** A Piece reaching out of its Room, as the message key a UI renders. */
interface ReachConflict {
  message: 'pieceReachesOutOfFootprint' | 'pieceReachesAboveCeiling'
}

/** A Piece running into a Fixture of its Room, named by its kind and its index among the Room's Fixtures. */
interface FixtureConflict {
  message: 'pieceRunsIntoFixture'
  kind: Fixture['kind']
  fixture: number
}

/** A Piece running into another Piece of its Furnishing, named by its Product's Name and its index among the Pieces. */
interface PieceConflict {
  message: 'pieceRunsIntoPiece'
  product: string
  piece: number
}

/** A Piece reaching into the Clearance of an Opening of its Room, named by its kind and its index among the Room's Openings. */
interface OpeningConflict {
  message: 'pieceBlocksOpening'
  kind: OpeningWithClearance['kind']
  opening: number
}

/** What a Piece runs into or blocks, with the message key a UI renders. */
export type Conflict = ReachConflict | FixtureConflict | PieceConflict | OpeningConflict

/** A Piece's box in place, with the Product it is and what it runs into or blocks: nothing for one that fits (ADR 0004). */
export interface PieceBox<TProduct extends Product = Product> extends BoxInPlace<TProduct> {
  conflicts: Conflict[]
}

/** Whether the heights from `bottom` to `top` share more than the Tolerance. */
const isSharingHeight = (box: BoxInPlace, bottom: number, top: number): boolean =>
  Math.min(box.top, top) - Math.max(box.bottom, bottom) > tolerance

/**
 * No overlap: whether the space the box shares with the Fixture is thicker than the Tolerance. A chimney, a column or a
 * Stair takes up the space from the Floor up to the Ceiling, a Beam from its lower edge up to the Ceiling, and a Plinth
 * from the Floor up to its upper edge. Under the Ceiling, the shared space counts where the Ceiling lies more than the
 * Tolerance above its bottom, or where the Footprint is open to the sky.
 */
const isRunningIntoFixture = (box: BoxInPlace, fixture: Fixture, { ceiling }: RoomGeometry): boolean => {
  if (fixture.kind === 'plinth')
    return isSharingHeight(box, 0, fixture.upperEdge) && hasThickOverlapWith(box.corners, [fixture.outline], tolerance)
  const bottom = Math.max(box.bottom, fixture.kind === 'beam' ? fixture.lowerEdge : 0)
  return (
    isSharingHeight(box, bottom, Infinity) && isReachingInto(box.corners, ceiling, bottom, fixture.outline, tolerance)
  )
}

/** No overlap: whether the space the two boxes share is thicker than the Tolerance. */
const isRunningIntoBox = (box: BoxInPlace, other: BoxInPlace): boolean =>
  isSharingHeight(box, other.bottom, other.top) && hasThickOverlapWith(box.corners, [other.corners], tolerance)

/** No overlap: whether the space the box shares with the Opening's Clearance is thicker than the Tolerance. */
const isBlocking = (box: BoxInPlace, opening: OpeningWithClearance, room: RoomGeometry): boolean =>
  isSharingHeight(box, 0, opening.height) && hasThickOverlapWith(box.corners, clearanceOf(room, opening), tolerance)

/**
 * The box of each Piece of the Furnishing in its Room, with what it runs into or blocks, none for one that fits (ADR 0004).
 * Unturned, its width runs along its edge and its depth away from it, its back towards the edge, on the side the Room
 * lies on: the left, as the Footprint runs counterclockwise. A Piece naming no Product or no edge, or one on an edge of
 * no length, which its Home's schema rejects, has none. Lies inside or fits: no point of its box lies more than the
 * Tolerance outside the Footprint seen from above, or above the Ceiling over it, which its top shows, as its sides are
 * upright; where the Footprint is open to the sky, nothing lies above it. No overlap: the space it shares with a
 * Fixture of its Room, with another Piece of its Furnishing or with the Clearance of a Door or a Passage of its Room, is
 * nowhere more than the Tolerance high all over a region thicker than the Tolerance seen from above; a pair of Pieces is
 * reported for each of the two.
 */
export const boxesOf = <TProduct extends Product>(
  room: RoomGeometry,
  furnishing: Furnishing,
  products: TProduct[]
): PieceBox<TProduct>[] => {
  const boxes = boxesInPlaceOf(room, furnishing, products)
  return boxes.map(({ piece, box }): PieceBox<TProduct> => ({
    ...box,
    conflicts: [
      ...(isInside(box.corners, [room.footprint], tolerance)
        ? []
        : [{ message: 'pieceReachesOutOfFootprint' } as const]),
      ...(isBelowFaces(
        box.corners.map(([x, y]): Point3 => [x, y, box.top]),
        room.ceiling,
        tolerance
      )
        ? []
        : [{ message: 'pieceReachesAboveCeiling' } as const]),
      ...room.fixtures.flatMap((fixture, j) =>
        isRunningIntoFixture(box, fixture, room)
          ? [{ message: 'pieceRunsIntoFixture', kind: fixture.kind, fixture: j } as const]
          : []
      ),
      ...boxes.flatMap(other =>
        other.piece !== piece && isRunningIntoBox(box, other.box)
          ? [{ message: 'pieceRunsIntoPiece', product: other.box.product.name, piece: other.piece } as const]
          : []
      ),
      ...room.openings.flatMap((opening, j) =>
        opening.kind !== 'window' && isBlocking(box, opening, room)
          ? [{ message: 'pieceBlocksOpening', kind: opening.kind, opening: j } as const]
          : []
      )
    ]
  }))
}
