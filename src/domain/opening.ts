import { z } from 'zod'
import { isRectangle } from '../lib/geometry/index.ts'
import { footprintCorner } from './footprint.ts'
import { length, millimetres, tolerance } from './tolerance.ts'

/** Into the Room or out of it. */
const swing = z.enum(['in', 'out'])
/** The Wall by its edge index, and the Opening's near side measured from the edge's start corner. */
const wallOpeningFields = { edge: z.int(), offset: millimetres, width: length, height: length }
const wallOpening = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('door'),
    ...wallOpeningFields,
    leaf: z.discriminatedUnion('kind', [
      // The hinge side is seen from inside the Room.
      z.strictObject({ kind: z.literal('hinged'), hinge: z.enum(['left', 'right']), swing }),
      z.strictObject({ kind: z.literal('sliding') })
    ])
  }),
  // A Window's height is measured from its sill, which may sit at the Floor.
  z.strictObject({ kind: z.literal('window'), ...wallOpeningFields, sill: millimetres.nonnegative(), swing }),
  z.strictObject({ kind: z.literal('passage'), ...wallOpeningFields })
])
/** The Ceiling face by its index, and the Window's rectangle seen from above. */
const roofWindow = z.strictObject({
  kind: z.literal('window'),
  face: z.int(),
  corners: z.array(footprintCorner).length(4)
})
export type WallOpening = z.infer<typeof wallOpening>
export type RoofWindow = z.infer<typeof roofWindow>

/**
 * An Opening with a face sits in the Ceiling, where only a Window may. A Door or Passage there gets that one issue
 * and no other; every other Opening is checked against the shape its place calls for. The shape is picked by hand,
 * since a union would hide the issues of the shape that fits behind a single invalid_union.
 */
export const openingSchema = z.custom<WallOpening | RoofWindow>().superRefine((value: unknown, context) => {
  const isInCeiling = typeof value === 'object' && value !== null && 'face' in value
  if (isInCeiling && 'kind' in value && (value.kind === 'door' || value.kind === 'passage'))
    return context.addIssue('onlyWindowsMaySitInCeiling')
  for (const issue of (isInCeiling ? roofWindow : wallOpening).safeParse(value).error?.issues ?? [])
    context.addIssue({ ...issue })
})

/** Where an Opening in a Wall starts above the Floor: a Window at its sill, any other at the Floor. */
export const bottomOf = (opening: WallOpening): number => (opening.kind === 'window' ? opening.sill : 0)

/** Rectangle: whether the Window in the Ceiling is a rectangle seen from above. */
export const isRoofWindowRectangle = ({ corners }: RoofWindow): boolean => isRectangle(corners, tolerance)
