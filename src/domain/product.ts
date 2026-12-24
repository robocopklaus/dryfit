import { z } from 'zod'
import { colourSchema } from './colour.ts'
import { letterOrDigit, nameSchema, slugOf } from './name.ts'
import { length } from './tolerance.ts'

/** A size of a Product, saved in an integer column of its own. */
const size = z.int32().positive()

/**
 * How deep a Clearance each Piece of a Product needs, in millimetres: in front of it, behind it, at both its sides, and
 * at either of them, where one free side is enough. The last two are checked apart from each other.
 */
const pieceClearanceSchema = z.strictObject({
  front: length.optional(),
  back: length.optional(),
  sides: length.optional(),
  eitherSide: length.optional()
})

export type PieceClearance = z.infer<typeof pieceClearanceSchema>

/**
 * A Product of a Home: its optional Brand, its box in millimetres, the Clearance each Piece of it needs, if any, whether
 * its Pieces may stand in the Clearance of others, whether it is cut to the Ceiling, an optional colour as `#rrggbb` and
 * an optional model, the path of a GLB file relative to the Home's file. The scripts read the file, as the domain layer
 * sees only its path. A Product that leaves out either of the two flags is as one that gives it as false.
 */
export const productSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema,
  // A letter or digit, as a Name needs, but no Name: many Products share one Brand.
  brand: z.string().regex(letterOrDigit, 'brandMustContainLetterOrDigit').optional(),
  width: size,
  depth: size,
  height: size,
  clearance: pieceClearanceSchema.optional(),
  canStandInClearance: z.boolean().optional(),
  isCutToCeiling: z.boolean().optional(),
  colour: colourSchema.optional(),
  model: z.string().optional()
})

export type Product = z.infer<typeof productSchema>

/** A saved Product, which always carries its id and slug, and in place of its model's path whether it has one. */
export interface SavedProduct extends Omit<Product, 'model'> {
  id: string
  slug: string
  hasModel: boolean
}

/** The Product a Piece names, matched by Name, or undefined when its Home holds none. */
export const productNamed = <TProduct extends Product>(products: TProduct[], name: string): TProduct | undefined =>
  products.find(({ name: other }) => slugOf(other) === slugOf(name))
