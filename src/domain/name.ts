import { z } from 'zod'

/** The letters and digits of a name, lowercased and joined by single hyphens: two names are the same Name when their slugs are. */
export const slugOf = (name: string): string =>
  name
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join('-')

/** A name with a letter or digit, so its slug is not empty. */
export const nameSchema = z.string().regex(/[\p{L}\p{N}]/u, 'nameMustContainLetterOrDigit')
