/** Measuring: Room geometry comes in whole millimetres, each measured point off by up to the Tolerance. */
import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
export const tolerance = 5

export const millimetres = z.int()
/** A length is positive, unlike a coordinate or an offset along an edge. */
export const length = millimetres.positive()
/** Unmeasured: a part carries this mark only when it was not measured, so a measured part leaves it out. */
export const unmeasured = z.literal(false).optional()
