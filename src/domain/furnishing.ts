import { z } from 'zod'
import { fromFrameOf, isBelowFaces, isInside, type Point, type Point3, segmentsOf } from '../lib/geometry/index.ts'
import { nameSchema, slugOf } from './name.ts'
import type { RoomGeometry } from './room.ts'
import { millimetres, tolerance } from './tolerance.ts'

/** A size of a Product, saved in an integer column of its own. */
const size = z.int32().positive()

/** A Product of a Home: its box in millimetres and an optional colour as `#rrggbb`. */
export const productSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  width: size,
  depth: size,
  height: size,
  colour: z
    .string()
    .regex(/^#[\da-f]{6}$/i, 'colourMustBeHexTriplet')
    .optional()
})

export type Product = z.infer<typeof productSchema>

/** A saved Product, which always carries its id and slug. */
export interface SavedProduct extends Product {
  id: string
  slug: string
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

/** A Piece's box in place, with the Product it is. */
export interface PieceBox {
  product: Product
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

/** The box of the Piece in its Room, as `boxesOf` sets it out, or undefined for one naming no Product or no edge. */
const boxOf = ({ footprint }: RoomGeometry, piece: Piece, products: Product[]): PieceBox | undefined => {
  const { product: name, edge, offset, distance, turn, elevation } = piece
  const product = products.find(({ name: other }) => slugOf(other) === slugOf(name))
  const segment = segmentsOf(footprint)[edge]
  if (!product || !segment) return undefined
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
  return { product, corners, bottom: elevation, top: elevation + height }
}

/**
 * The box of each Piece of the Furnishing in its Room. Unturned, its width runs along its edge and its depth away from
 * it, its back towards the edge, on the side the Room lies on: the left, as the Footprint runs counterclockwise.
 * A Piece naming no Product or no edge, which its Home's schema rejects, has none.
 */
export const boxesOf = (room: RoomGeometry, { pieces }: Furnishing, products: Product[]): PieceBox[] =>
  pieces.flatMap(piece => boxOf(room, piece, products) ?? [])

/** What a Piece runs into, as the message key a UI renders. */
export interface Conflict {
  message: 'pieceReachesOutOfFootprint' | 'pieceReachesAboveCeiling'
}

/**
 * What each Piece of the Furnishing runs into, in the order of its Pieces, none for one that fits (ADR 0004). Lies
 * inside or fits: no point of its box lies more than the Tolerance outside the Footprint seen from above, or above the
 * Ceiling over it, which its top shows, as its sides are upright; where the Footprint is open to the sky, nothing lies
 * above it. A Piece naming no Product or no edge, which its Home's schema rejects, has none.
 */
export const conflictsOf = (room: RoomGeometry, { pieces }: Furnishing, products: Product[]): Conflict[][] =>
  pieces.map(piece => {
    const box = boxOf(room, piece, products)
    if (!box) return []
    const top = box.corners.map(([x, y]): Point3 => [x, y, box.top])
    return [
      ...(isInside(box.corners, [room.footprint], tolerance)
        ? []
        : [{ message: 'pieceReachesOutOfFootprint' } as const]),
      ...(isBelowFaces(top, room.ceiling, tolerance) ? [] : [{ message: 'pieceReachesAboveCeiling' } as const])
    ]
  })
