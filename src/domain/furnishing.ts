import { z } from 'zod'
import {
  hasThickOverlapWith,
  isBelowFaces,
  isBelowFacesSomewhere,
  isInside,
  isReachingInto,
  type Point,
  type Point3
} from '../lib/geometry/index.ts'
import { clearanceOf, hasClearance, type OpeningWithClearance } from './clearance.ts'
import type { Fixture } from './fixture.ts'
import { nameSchema } from './name.ts'
import { bottomOf, heightsOf, type Opening } from './opening.ts'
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
  kind: Opening['kind']
  opening: number
}

/** A Piece whose Clearance does not lie inside its Room. */
interface ClearanceReachConflict {
  message: 'clearanceReachesOutOfFootprint' | 'clearanceReachesAboveCeiling'
}

/** A Piece whose Clearance a Fixture of its Room reaches into. */
interface BlockedByFixtureConflict {
  message: 'pieceIsBlockedByFixture'
  kind: Fixture['kind']
  fixture: number
}

/** A Piece whose Clearance another Piece of its Furnishing reaches into. */
interface BlockedByPieceConflict {
  message: 'pieceIsBlockedByPiece'
  product: string
  piece: number
}

type ClearanceConflict = ClearanceReachConflict | BlockedByFixtureConflict | BlockedByPieceConflict

/** What a Piece runs into or blocks, with the message key a UI renders. */
export type Conflict = ReachConflict | FixtureConflict | PieceConflict | OpeningConflict | ClearanceConflict

/** A Piece's box in place, with the Product it is and what it runs into or blocks: nothing for one that fits (ADR 0004). */
export interface PieceBox<TProduct extends Product = Product> extends BoxInPlace<TProduct> {
  conflicts: Conflict[]
}

/** The space a box takes up, or what it may run into or block does: outlines seen from above, all running the same way, over a span of heights. */
interface Solid {
  outlines: Point[][]
  bottom: number
  /** Infinite where only the Ceiling ends it. */
  top: number
  /** Whether it ends at the Ceiling where that lies below its top. */
  isUnderCeiling: boolean
}

/**
 * The space a Fixture takes up: a chimney, a column or a Stair from the Floor up to the Ceiling, a Beam from its lower
 * edge up to the Ceiling, and a Plinth from the Floor up to its upper edge.
 */
const solidOfFixture = (fixture: Fixture): Solid => ({
  outlines: [fixture.outline],
  bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
  ...(fixture.kind === 'plinth'
    ? { top: fixture.upperEdge, isUnderCeiling: false }
    : { top: Infinity, isUnderCeiling: true })
})

/** The space a box takes up. */
const solidOfBox = ({ product, corners, bottom, top }: BoxInPlace): Solid => ({
  outlines: [corners],
  bottom,
  top,
  isUnderCeiling: product.isCutToCeiling ?? false
})

/**
 * The space an Opening's Clearance takes up: under a Window's sloping top up to its higher side across the whole width,
 * so it errs on the side of reporting.
 */
const solidOfClearance = (room: RoomGeometry, opening: OpeningWithClearance): Solid => ({
  outlines: clearanceOf(room, opening),
  bottom: bottomOf(opening),
  top: bottomOf(opening) + Math.max(...heightsOf(opening)),
  isUnderCeiling: false
})

/**
 * No overlap: whether the space the box shares with the other solid is thicker than the Tolerance. Where either ends at
 * the Ceiling, the shared space counts where the Ceiling lies more than the Tolerance above its
 * bottom, or where the Footprint is open to the sky.
 */
const isRunningInto = (box: BoxInPlace, other: Solid, { ceiling }: RoomGeometry): boolean => {
  const bottom = Math.max(box.bottom, other.bottom)
  if (Math.min(box.top, other.top) - bottom <= tolerance) return false
  return solidOfBox(box).isUnderCeiling || other.isUnderCeiling
    ? isReachingInto(box.corners, ceiling, bottom, other.outlines, tolerance)
    : hasThickOverlapWith(box.corners, other.outlines, tolerance)
}

/**
 * Lies inside or fits: whether the box lies below the Ceiling. No point of it lies more than the Tolerance above the
 * Ceiling over it, which its top shows, as its sides are upright; where the Footprint is open to the sky, nothing lies
 * above it. One cut to the Ceiling keeps its width and depth at its underside, so that lies nowhere more than the
 * Tolerance above the Ceiling, and reaches its height somewhere over the Footprint.
 */
const isBelowCeiling = (
  { product, corners, bottom, top }: BoxInPlace,
  { ceiling, footprint }: RoomGeometry
): boolean => {
  const isLevelBelow = (height: number): boolean =>
    isBelowFaces(
      corners.map(([x, y]): Point3 => [x, y, height]),
      ceiling,
      tolerance
    )
  return product.isCutToCeiling
    ? isLevelBelow(bottom) && isBelowFacesSomewhere(corners, ceiling, top, footprint, tolerance)
    : isLevelBelow(top)
}

/** The Clearance of a Piece as a box in front of its own, or undefined where its Product gives none. */
const clearanceBoxOf = (box: BoxInPlace): BoxInPlace | undefined => {
  const { product, corners } = box
  const [nearBack, , farFront, nearFront] = corners
  if (!product.clearance || !nearBack || !farFront || !nearFront) return undefined
  const scale = product.clearance / product.depth
  const [dx, dy] = [(nearFront[0] - nearBack[0]) * scale, (nearFront[1] - nearBack[1]) * scale]
  const moved = ([x, y]: Point): Point => [x + dx, y + dy]
  return { ...box, corners: [nearFront, farFront, moved(farFront), moved(nearFront)] }
}

/** What keeps the Clearance of the Piece at the index from being free. */
const clearanceConflictsOf = (
  { piece, box }: IndexedBox<Product>,
  boxes: IndexedBox<Product>[],
  room: RoomGeometry
): ClearanceConflict[] => {
  const clearance = clearanceBoxOf(box)
  if (!clearance) return []
  const levels = clearance.corners.map(([x, y]): Point3 => [x, y, box.product.isCutToCeiling ? box.bottom : box.top])
  return [
    ...(isInside(clearance.corners, [room.footprint], tolerance)
      ? []
      : [{ message: 'clearanceReachesOutOfFootprint' } as const]),
    ...(isBelowFaces(levels, room.ceiling, tolerance) ? [] : [{ message: 'clearanceReachesAboveCeiling' } as const]),
    ...room.fixtures.flatMap((fixture, j) =>
      isRunningInto(clearance, solidOfFixture(fixture), room)
        ? [{ message: 'pieceIsBlockedByFixture', kind: fixture.kind, fixture: j } as const]
        : []
    ),
    ...boxes.flatMap(other =>
      other.piece !== piece && isRunningInto(clearance, solidOfBox(other.box), room)
        ? [{ message: 'pieceIsBlockedByPiece', product: other.box.product.name, piece: other.piece } as const]
        : []
    )
  ]
}

/**
 * The box of each Piece of the Furnishing in its Room, with what it runs into or blocks, none for one that fits (ADR 0004).
 * Unturned, its width runs along its edge and its depth away from it, its back towards the edge, on the side the Room
 * lies on: the left, as the Footprint runs counterclockwise. A Piece naming no Product or no edge, or one on an edge of
 * no length, which its Home's schema rejects, has none. Lies inside or fits: no point of its box lies more than the
 * Tolerance outside the Footprint seen from above, and it lies below the Ceiling. No overlap: the space it shares with a
 * Fixture of its Room, with another Piece of its Furnishing or with the Clearance of an Opening of its Room, is nowhere
 * more than the Tolerance high all over a region thicker than the Tolerance seen from above; a pair of Pieces is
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
      ...(isBelowCeiling(box, room) ? [] : [{ message: 'pieceReachesAboveCeiling' } as const]),
      ...room.fixtures.flatMap((fixture, j) =>
        isRunningInto(box, solidOfFixture(fixture), room)
          ? [{ message: 'pieceRunsIntoFixture', kind: fixture.kind, fixture: j } as const]
          : []
      ),
      ...boxes.flatMap(other =>
        other.piece !== piece && isRunningInto(box, solidOfBox(other.box), room)
          ? [{ message: 'pieceRunsIntoPiece', product: other.box.product.name, piece: other.piece } as const]
          : []
      ),
      ...room.openings.flatMap((opening, j) =>
        hasClearance(opening) && isRunningInto(box, solidOfClearance(room, opening), room)
          ? [{ message: 'pieceBlocksOpening', kind: opening.kind, opening: j } as const]
          : []
      ),
      ...clearanceConflictsOf({ piece, box }, boxes, room)
    ]
  }))
}
