import { z } from 'zod'

/** Geometric checks let measurements be off by up to this many millimetres. */
export const tolerance = 5

export const millimetres = z.int()
/** A length is positive, unlike a coordinate or an offset along an edge. */
export const length = millimetres.positive()
