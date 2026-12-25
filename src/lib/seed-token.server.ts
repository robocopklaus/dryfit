import { z } from 'zod'

const seedTokenSchema = z
  // What a Bearer header may carry (RFC 6750), as `fetch` prints a header it cannot send, and the token with it.
  .string()
  .regex(/^[\w.~+/-]+=*$/, 'Set SEED_TOKEN to letters and digits, such as `openssl rand -hex 32` prints')
  .optional()

/** The token that lets a Home be seeded over HTTP, the same on both sides, or undefined where none is set. */
export const readSeedToken = (): string | undefined => seedTokenSchema.parse(process.env.SEED_TOKEN || undefined)
