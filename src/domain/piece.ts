import { z } from 'zod'
import {
  fromFrameOf,
  type Point,
  type Point3,
  type PolygonWithHoles,
  segmentLength,
  segmentsOf,
  solidUnder
} from '../lib/geometry/index.ts'
import { nameSchema } from './name.ts'
import type { Product } from './product.ts'
import type { RoomGeometry } from './room.ts'
import { millimetres, tolerance } from './tolerance.ts'

const notNegative = millimetres.nonnegative()

/**
 * A Piece: the Product it is, by Name, set out from an edge of its Room's Footprint by the edge index. Its back runs
 * along the edge from `offset` past the edge's first corner, `distance` in from the edge on the Room's side. It is
 * turned about its centre by `turn` degrees counterclockwise seen from above, its underside `elevation` above the Floor.
 */
export const pieceSchema = z.strictObject({
  product: nameSchema,
  edge: z.int(),
  offset: notNegative,
  distance: notNegative.default(0),
  turn: z.number().default(0),
  elevation: notNegative.default(0)
})

export type Piece = z.infer<typeof pieceSchema>

/** A Piece's box in place, with the Product it is. */
export interface BoxInPlace<TProduct extends Product = Product> {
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
  /**
   * For a Product cut to the Ceiling, the faces of what the Ceiling leaves of the box, heights up from the Floor, each
   * running counterclockwise seen from outside and its holes the other way. The Ceiling cuts the box
   * up to the Tolerance past its border, and nothing cuts it beyond, under open sky or outside the Footprint.
   */
  cutFaces?: PolygonWithHoles<Point3>[]
}

/** The box of the Piece of the Product in its Room, or undefined on an edge its Footprint lacks or one of no length. */
export const boxInPlaceOf = <TProduct extends Product>(
  { footprint, ceiling }: RoomGeometry,
  { edge, offset, distance, turn, elevation }: Piece,
  product: TProduct
): BoxInPlace<TProduct> | undefined => {
  const segment = segmentsOf(footprint)[edge]
  if (!segment || segmentLength(segment) === 0) return undefined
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
  const [bottom, top] = [elevation, elevation + height]
  return {
    product,
    corners,
    bottom,
    top,
    ...(product.isCutToCeiling && { cutFaces: solidUnder(corners, bottom, top, ceiling, tolerance) })
  }
}

/** The space something takes up, such as a Piece, a Fixture or an Opening's Clearance: outlines seen from above, all running the same way, over a span of heights. */
export interface Solid {
  outlines: Point[][]
  bottom: number
  /** Infinite where only the Ceiling ends it. */
  top: number
  /** Whether it ends at the Ceiling where that lies below its top. */
  isUnderCeiling: boolean
}

/** The space a box takes up. */
export const solidOfBox = ({ product, corners, bottom, top }: BoxInPlace): Solid => ({
  outlines: [corners],
  bottom,
  top,
  isUnderCeiling: product.isCutToCeiling ?? false
})
