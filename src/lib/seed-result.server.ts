import { z } from 'zod'

const issueSchema = z.object({
  message: z.string(),
  path: z.array(z.union([z.string(), z.number(), z.symbol()]))
})

/** What became of a Home given to seed: only `saved` saved it. */
export const seedResultSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('saved') }),
  z.object({ outcome: z.literal('invalid'), issues: z.array(issueSchema) })
])

export type SeedResult = z.infer<typeof seedResultSchema>

/** What `/seed` answers: what became of the Home, or that it took none, as its token is missing on either side or differs. */
export const seedAnswerSchema = z.discriminatedUnion('outcome', [
  ...seedResultSchema.options,
  z.object({ outcome: z.literal('noTokenSet') }),
  z.object({ outcome: z.literal('wrongToken') })
])

export type SeedAnswer = z.infer<typeof seedAnswerSchema>

/** The field of a request to `/seed` beside its models, each of which is a file in the field `modelField` names. */
export const seedRequestSchema = z.object({ home: z.string() })

/**
 * The field of a request to `/seed` that holds the model at the path a Product gives. The path is encoded, as a form
 * escapes some characters of a field's name without a way to tell them from the same escape in the name itself.
 */
export const modelField = (path: string): string => `model:${Buffer.from(path).toString('base64url')}`
