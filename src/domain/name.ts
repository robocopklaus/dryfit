import { z } from 'zod'

/**
 * The words of a name, its runs of letters with their marks and of digits, lowercased and joined by single hyphens: two
 * names are the same Name when their slugs are. Lowercasing comes first, as it can split a letter into one and a mark.
 */
export const slugOf = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .join('-')

/** A name with a letter or digit, so its slug is not empty. */
export const nameSchema = z.string().regex(/[\p{L}\p{N}]/u, 'nameMustContainLetterOrDigit')

export interface Named {
  name: string
}

/**
 * The index of each item whose Name an earlier item holds. It skips an item without a usable name, so it reads a list
 * whose items have issues of their own.
 */
export const indicesOfRepeatedNames = (items: Named[]): number[] => {
  const slugs = new Set<string>()
  return [...items.entries()].flatMap(([i, item]) => {
    const name: unknown = (item as Partial<Named> | null)?.name
    if (typeof name !== 'string') return []
    const slug = slugOf(name)
    const isRepeated = slugs.has(slug)
    slugs.add(slug)
    return isRepeated ? [i] : []
  })
}
