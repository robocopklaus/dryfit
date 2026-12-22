import { z } from 'zod'
import { colourSchema } from './colour.ts'
import { letterOrDigit } from './name.ts'

/** A Finish: its colour and, optionally, what it is called, such as an oak parquet's product line. */
export const finishSchema = z.strictObject({
  colour: colourSchema,
  // A letter or digit, as a Name needs, but no Name: two Rooms may share one Finish.
  description: z.string().regex(letterOrDigit, 'descriptionMustContainLetterOrDigit').optional()
})

export type Finish = z.infer<typeof finishSchema>
