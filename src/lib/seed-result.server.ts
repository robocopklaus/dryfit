import { z } from 'zod'

const pageSchema = z.object({
  /**
   * The name of the Home, Storey or Room the page shows, with ` plan` after a Storey's or Room's name on its Plan,
   * ` furnished` when it shows its Rooms furnished, ` up to ` and a Storey's name after the Home's when the page cuts
   * away the Storeys above that one, and ` with ` and a Furnishing's name at the end when a Room's page shows that
   * Furnishing, then ` piece ` and a Piece's number when that Piece is picked on its Plan.
   */
  name: z.string(),
  path: z.string()
})

export type Page = z.infer<typeof pageSchema>

const savedDifferenceSchema = z.object({
  /**
   * Where the value lies in the file, such as `at storeys[1].rooms[3]`, or for one the file lacks, its Name, its
   * Storey's for a Room, and the list it belongs in.
   */
  where: z.string(),
  isOnlySaved: z.boolean(),
  /** The saved value, in the shape the file holds it. */
  saved: z.unknown()
})

/** A value saved past the file of a Home: one that differs from the file's, or that the file lacks. */
export type SavedDifference = z.infer<typeof savedDifferenceSchema>

const issueSchema = z.object({
  message: z.string(),
  path: z.array(z.union([z.string(), z.number(), z.symbol()]))
})

/** What became of a Home given to seed: only `saved` saved it. */
export const seedResultSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('saved'), pages: z.array(pageSchema) }),
  z.object({ outcome: z.literal('invalid'), issues: z.array(issueSchema) }),
  z.object({ outcome: z.literal('differs'), differences: z.array(savedDifferenceSchema) })
])

export type SeedResult = z.infer<typeof seedResultSchema>

/** What `/seed` answers: what became of the Home, or that it took none, as its token is missing on either side or differs. */
export const seedAnswerSchema = z.discriminatedUnion('outcome', [
  ...seedResultSchema.options,
  z.object({ outcome: z.literal('noTokenSet') }),
  z.object({ outcome: z.literal('wrongToken') })
])

export type SeedAnswer = z.infer<typeof seedAnswerSchema>

/** The fields of a request to `/seed` beside its models, each of which is a file in the field `modelField` names. */
export const seedRequestSchema = z.object({ home: z.string(), replace: z.literal('true').optional() })

/**
 * The field of a request to `/seed` that holds the model at the path a Product gives. The path is encoded, as a form
 * escapes some characters of a field's name without a way to tell them from the same escape in the name itself.
 */
export const modelField = (path: string): string => `model:${Buffer.from(path).toString('base64url')}`
