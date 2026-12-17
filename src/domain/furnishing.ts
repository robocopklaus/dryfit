import { z } from 'zod'
import { nameSchema } from './name.ts'
import { millimetres } from './tolerance.ts'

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
