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
import { clearanceOfOpening, clearancesOfPiece, hasClearance, type OpeningWithClearance } from './clearance.ts'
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

/** The box of each Piece of the Furnishing in its Room, as `boxesOf` gives it, without its conflicts. */
export const boxesInPlaceOf = <TProduct extends Product>(
  room: RoomGeometry,
  { pieces }: Furnishing,
  products: TProduct[]
): IndexedBox<TProduct>[] =>
  pieces.flatMap((placed, piece) => {
    const product = productNamed(products, placed.product)
    const box = product && boxInPlaceOf(room, placed, product)
    return box ? [{ piece, box }] : []
  })

/** A Piece or its Clearance reaching out of its Room, as the message key a UI renders. */
interface ReachConflict {
  message:
    | 'pieceReachesOutOfFootprint'
    | 'pieceReachesAboveCeiling'
    | 'clearanceInFrontReachesOutOfFootprint'
    | 'clearanceBehindReachesOutOfFootprint'
    | 'clearanceBesideReachesOutOfFootprint'
    | 'clearanceInFrontReachesAboveCeiling'
    | 'clearanceBehindReachesAboveCeiling'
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
export type Conflict = ReachConflict | FixtureConflict | PieceConflict | OpeningConflict

/** A Piece's box in place, with the Product it is and its conflicts: none for one that fits (ADR 0004). */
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
export const solidOfFixture = (fixture: Fixture): Solid => ({
  outlines: [fixture.outline],
  bottom: fixture.kind === 'beam' ? fixture.lowerEdge : 0,
  ...(fixture.kind === 'plinth'
    ? { top: fixture.upperEdge, isUnderCeiling: false }
    : { top: Infinity, isUnderCeiling: true })
})

/** The space a box takes up. */
export const solidOfBox = ({ product, corners, bottom, top }: BoxInPlace): Solid => ({
  outlines: [corners],
  bottom,
  top,
  isUnderCeiling: product.isCutToCeiling ?? false
})

/**
 * The space an Opening's Clearance takes up: under a Window's sloping top up to its higher side across the whole width,
 * so it errs on the side of reporting.
 */
const solidOfOpeningClearance = (room: RoomGeometry, opening: OpeningWithClearance): Solid => ({
  outlines: clearanceOfOpening(room, opening),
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

/** Each Fixture and other box any of the boxes, a Piece's own or its Clearances, runs into, once, as a conflict with the message. */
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
    boxes.some(box => isRunningInto(box, solidOfBox(other.box), room))
      ? [{ message: pieceMessage, product: other.box.product.name, piece: other.piece }]
      : []
  )
]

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

/** What keeps the Clearances of the Piece from being free, nothing where its Product gives none. */
const clearanceConflictsOf = (box: BoxInPlace, others: IndexedBox<Product>[], room: RoomGeometry): Conflict[] => {
  const inTheWay = others.filter(other => !other.box.product.canStandInClearance)
  const isOutside = ({ corners }: BoxInPlace) => !isInside(corners, [room.footprint], tolerance)
  const isAboveCeiling = ({ product, corners, bottom, top }: BoxInPlace) =>
    !isLevelBelowCeiling(corners, product.isCutToCeiling ? bottom : top, room)
  const blockersOf = (clearances: BoxInPlace[]) =>
    overlapsOf(clearances, inTheWay, room, 'pieceIsBlockedByFixture', 'pieceIsBlockedByPiece')
  const eitherSide = clearancesOfPiece(box, 'eitherSide')
  return [
    ...clearancePlaces.flatMap(({ place, outOfFootprint, aboveCeiling }): Conflict[] => {
      const clearances = clearancesOfPiece(box, place)
      return [
        ...(clearances.some(isOutside) ? [{ message: outOfFootprint }] : []),
        ...(clearances.some(isAboveCeiling) ? [{ message: aboveCeiling }] : [])
      ]
    }),
    ...blockersOf(clearancePlaces.flatMap(({ place }) => clearancesOfPiece(box, place))),
    ...(eitherSide.length > 0 &&
    eitherSide.every(side => isOutside(side) || isAboveCeiling(side) || blockersOf([side]).length > 0)
      ? [{ message: 'neitherSideIsFree' } as const]
      : [])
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
  return boxes.map(({ piece, box }): PieceBox<TProduct> => {
    const others = boxes.filter(other => other.piece !== piece)
    return {
      ...box,
      conflicts: [
        ...(isInside(box.corners, [room.footprint], tolerance)
          ? []
          : [{ message: 'pieceReachesOutOfFootprint' } as const]),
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
