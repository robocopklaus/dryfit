import { z } from 'zod'

/** A colour as `#rrggbb`. */
export const colourSchema = z.string().regex(/^#[\da-f]{6}$/i, 'colourMustBeHexTriplet')
