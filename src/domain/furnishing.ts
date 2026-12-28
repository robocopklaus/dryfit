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
import { clearancesOfPiece, hasClearance, solidOfOpeningClearance } from './clearance.ts'
import { type Fixture, solidOfFixture } from './fixture.ts'
import { nameSchema, slugOf } from './name.ts'
import type { Opening } from './opening.ts'
import { type BoxInPlace, boxInPlaceOf, pieceSchema, type Solid, solidOfBox } from './piece.ts'
import { type Product, productNamed } from './product.ts'
import type { RoomGeometry } from './room.ts'
import { tolerance } from './tolerance.ts'

export const furnishingSchema = z.strictObject({
  name: nameSchema,
  pieces: z.array(pieceSchema)
})

export type Furnishing = z.infer<typeof furnishingSchema>

/** A saved Furnishing, which always carries its id and slug. */
export interface SavedFurnishing extends Furnishing {
  id: string
  slug: string
}

/** A Room's Furnishings, saved or not, and the Name of the one chosen. */
interface RoomFurnishings<TFurnishing extends Furnishing> {
  chosenFurnishing?: string | undefined
  furnishings?: TFurnishing[] | undefined
}

/** The Room's Chosen Furnishing, matched by Name, or undefined when it has none. */
export const chosenFurnishingOf = <TFurnishing extends Furnishing>({
  chosenFurnishing,
  furnishings = []
}: RoomFurnishings<TFurnishing>): TFurnishing | undefined =>
  chosenFurnishing === undefined ? undefined : furnishings.find(({ name }) => slugOf(name) === slugOf(chosenFurnishing))

/** A Product of a Furnishing, with which of its Pieces are it, by their indices, at least one. */
export interface FurnishingProduct<TProduct extends Product = Product> {
  product: TProduct
  pieces: number[]
}

/**
 * Each Product the Furnishing's Pieces are, once, in the order it first appears among them. A Piece naming no Product,
 * which its Home's schema rejects, belongs to none.
 */
export const productsOf = <TProduct extends Product>(
  { pieces }: Furnishing,
  products: TProduct[]
): FurnishingProduct<TProduct>[] => {
  const byProduct = new Map<TProduct, number[]>()
  for (const [i, piece] of pieces.entries()) {
    const product = productNamed(products, piece.product)
    if (product) byProduct.set(product, [...(byProduct.get(product) ?? []), i])
  }
  return [...byProduct].map(([product, itsPieces]) => ({ product, pieces: itsPieces }))
}

/** A box in place that names its Piece. */
interface IndexedBox<TProduct extends Product> extends BoxInPlace<TProduct> {
  /** Its index among the Pieces of its Furnishing, not among the boxes, as a Piece may have no box. */
  piece: number
}

/** The box of each Piece of the Furnishing in its Room, as `boxesOf` gives it, without its conflicts. */
export const boxesInPlaceOf = <TProduct extends Product>(
  room: RoomGeometry,
  { pieces }: Furnishing,
  products: TProduct[]
): IndexedBox<TProduct>[] =>
  pieces.flatMap((placed, piece) => {
    const product = productNamed(products, placed.product)
    const box = product && boxInPlaceOf(room, placed, product)
    return box ? [{ ...box, piece }] : []
  })

/** A Piece or its Clearance reaching out of its Room, or neither of a Piece's sides being free, as the message key a UI renders. */
interface SpaceConflict {
  message:
    | 'pieceReachesOutOfFootprint'
    | 'pieceReachesAboveCeiling'
    | 'clearanceInFrontReachesOutOfFootprint'
    | 'clearanceInFrontReachesAboveCeiling'
    | 'clearanceBehindReachesOutOfFootprint'
    | 'clearanceBehindReachesAboveCeiling'
    | 'clearanceBesideReachesOutOfFootprint'
    | 'clearanceBesideReachesAboveCeiling'
    | 'neitherSideIsFree'
}

/**
 * A Piece running into a Fixture of its Room, or blocked by one in its Clearance, named by its kind and its index among
 * the Room's Fixtures.
 */
interface FixtureConflict {
  message: 'pieceRunsIntoFixture' | 'pieceIsBlockedByFixture'
  kind: Fixture['kind']
  fixture: number
}

/**
 * A Piece running into another Piece of its Furnishing, or blocked by one in its Clearance, the other named by its
 * Product's Name and its index among the Pieces.
 */
interface PieceConflict {
  message: 'pieceRunsIntoPiece' | 'pieceIsBlockedByPiece'
  product: string
  piece: number
}

/** A Piece reaching into the Clearance of an Opening of its Room, named by its kind and its index among the Room's Openings. */
interface OpeningConflict {
  message: 'pieceBlocksOpening'
  kind: Opening['kind']
  opening: number
}

/** What a Piece runs into or blocks, or its Clearance runs into, with the message key a UI renders. */
export type Conflict = SpaceConflict | FixtureConflict | PieceConflict | OpeningConflict

/** A Piece's box in place, with the Product it is and its conflicts: none for one that fits (ADR 0004). */
export interface PieceBox<TProduct extends Product = Product> extends IndexedBox<TProduct> {
  conflicts: Conflict[]
}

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

const isInFootprint = ({ corners }: BoxInPlace, { footprint }: RoomGeometry): boolean =>
  isInside(corners, [footprint], tolerance)

/** Whether no point of the outline at the height lies more than the Tolerance above the Ceiling over it. */
const isLevelBelowCeiling = (corners: Point[], height: number, { ceiling }: RoomGeometry): boolean =>
  isBelowFaces(
    corners.map(([x, y]): Point3 => [x, y, height]),
    ceiling,
    tolerance
  )

/**
 * Lies inside or fits: whether the box lies below the Ceiling. No point of it lies more than the Tolerance above the
 * Ceiling over it, which its top shows, as its sides are upright; where the Footprint is open to the sky, nothing lies
 * above it. One cut to the Ceiling keeps its width and depth at its underside, so that lies nowhere more than the
 * Tolerance above the Ceiling, and reaches its height somewhere over the Footprint.
 */
const isBelowCeiling = ({ product, corners, bottom, top }: BoxInPlace, room: RoomGeometry): boolean =>
  product.isCutToCeiling
    ? isLevelBelowCeiling(corners, bottom, room) &&
      isBelowFacesSomewhere(corners, room.ceiling, top, room.footprint, tolerance)
    : isLevelBelowCeiling(corners, top, room)

/** Each Fixture and other Piece that any of the boxes, a Piece's own or its Clearance, runs into, as one conflict with the message. */
const overlapsOf = (
  boxes: BoxInPlace[],
  others: IndexedBox<Product>[],
  room: RoomGeometry,
  fixtureMessage: FixtureConflict['message'],
  pieceMessage: PieceConflict['message']
): Conflict[] => [
  ...room.fixtures.flatMap((fixture, j) =>
    boxes.some(box => isRunningInto(box, solidOfFixture(fixture), room))
      ? [{ message: fixtureMessage, kind: fixture.kind, fixture: j }]
      : []
  ),
  ...others.flatMap(other =>
    boxes.some(box => isRunningInto(box, solidOfBox(other), room))
      ? [{ message: pieceMessage, product: other.product.name, piece: other.piece }]
      : []
  )
]

/** Each place at which all of the Clearance a Product gives there must be free, with what is reported where it is not. */
const clearancePlaces = [
  {
    place: 'front',
    outOfFootprint: 'clearanceInFrontReachesOutOfFootprint',
    aboveCeiling: 'clearanceInFrontReachesAboveCeiling'
  },
  {
    place: 'back',
    outOfFootprint: 'clearanceBehindReachesOutOfFootprint',
    aboveCeiling: 'clearanceBehindReachesAboveCeiling'
  },
  {
    place: 'sides',
    outOfFootprint: 'clearanceBesideReachesOutOfFootprint',
    aboveCeiling: 'clearanceBesideReachesAboveCeiling'
  }
] as const

/**
 * What keeps the Clearance of the Piece in the box from being free, nothing where its Product gives none. The Clearance
 * is held to the criteria of the Piece's own box, except that one cut to the Ceiling need not reach its height anywhere
 * and that Pieces which may stand in it do not count. Where either side would do and neither is free, that alone is
 * reported, not what stands in the way (ADR 0001).
 */
const clearanceConflictsOf = (box: BoxInPlace, others: IndexedBox<Product>[], room: RoomGeometry): Conflict[] => {
  const blocking = others.filter(other => !other.product.canStandInClearance)
  const blockersOf = (boxes: BoxInPlace[]) =>
    overlapsOf(boxes, blocking, room, 'pieceIsBlockedByFixture', 'pieceIsBlockedByPiece')
  const isOutside = (clearance: BoxInPlace) => !isInFootprint(clearance, room)
  const isAboveCeiling = ({ product, corners, bottom, top }: BoxInPlace) =>
    !isLevelBelowCeiling(corners, product.isCutToCeiling ? bottom : top, room)
  const clearances = clearancePlaces.map(({ place, ...messages }) => ({
    ...messages,
    boxes: clearancesOfPiece(box, place)
  }))
  const eitherSide = clearancesOfPiece(box, 'eitherSide')
  const isFree = (side: BoxInPlace) => !isOutside(side) && !isAboveCeiling(side) && blockersOf([side]).length === 0
  return [
    ...clearances.flatMap(({ boxes, outOfFootprint, aboveCeiling }) => [
      ...(boxes.some(isOutside) ? [{ message: outOfFootprint }] : []),
      ...(boxes.some(isAboveCeiling) ? [{ message: aboveCeiling }] : [])
    ]),
    ...blockersOf(clearances.flatMap(({ boxes }) => boxes)),
    ...(eitherSide.length > 0 && !eitherSide.some(isFree) ? [{ message: 'neitherSideIsFree' } as const] : [])
  ]
}

/**
 * The box of each Piece of the Furnishing in its Room, with what it runs into or blocks and what its Clearance runs
 * into, none for one that fits (ADR 0004). Unturned, its width runs along its edge and its depth away from it, its back
 * towards the edge, on the side the Room lies on: the left, as the Footprint runs counterclockwise. A Piece naming no
 * Product or no edge, or one on an edge of no length, which its Home's schema rejects, has none. Lies inside or fits:
 * no point of its box lies more than the Tolerance outside the Footprint seen from above, and it lies below the
 * Ceiling. No overlap: the space it shares with a Fixture of its Room, with another Piece of its Furnishing or with the
 * Clearance of an Opening of its Room, is nowhere more than the Tolerance high all over a region thicker than the
 * Tolerance seen from above; a pair of Pieces is reported for each of the two. A Piece whose Clearance is not free is
 * reported, not what stands in it.
 */
export const boxesOf = <TProduct extends Product>(
  room: RoomGeometry,
  furnishing: Furnishing,
  products: TProduct[]
): PieceBox<TProduct>[] => {
  const boxes = boxesInPlaceOf(room, furnishing, products)
  return boxes.map((box): PieceBox<TProduct> => {
    const others = boxes.filter(other => other !== box)
    return {
      ...box,
      conflicts: [
        ...(isInFootprint(box, room) ? [] : [{ message: 'pieceReachesOutOfFootprint' } as const]),
        ...(isBelowCeiling(box, room) ? [] : [{ message: 'pieceReachesAboveCeiling' } as const]),
        ...overlapsOf([box], others, room, 'pieceRunsIntoFixture', 'pieceRunsIntoPiece'),
        ...room.openings.flatMap((opening, j) =>
          hasClearance(opening) && isRunningInto(box, solidOfOpeningClearance(room, opening), room)
            ? [{ message: 'pieceBlocksOpening', kind: opening.kind, opening: j } as const]
            : []
        ),
        ...clearanceConflictsOf(box, others, room)
      ]
    }
  })
}

/** How many conflicts the Pieces of the Furnishing have in its Room, all together: 0 when each fits. */
export const conflictCountOf = (room: RoomGeometry, furnishing: Furnishing, products: Product[]): number =>
  boxesOf(room, furnishing, products).flatMap(({ conflicts }) => conflicts).length

/**
 * The Pieces, by their indices, that a page tells by their number too, as a Name alone leaves open which one is meant:
 * those whose Product has several Pieces in the Furnishing, and those a conflict of another names. It takes the boxes of
 * all the Furnishing's Pieces.
 */
export const numberedPiecesOf = (boxes: PieceBox[]): number[] => {
  const named = boxes.flatMap(({ conflicts }) =>
    conflicts.flatMap(conflict => ('piece' in conflict ? conflict.piece : []))
  )
  return boxes
    .filter(box => named.includes(box.piece) || boxes.some(other => other !== box && other.product === box.product))
    .map(({ piece }) => piece)
}
