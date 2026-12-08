import { z } from 'zod'
import { nameSchema, slugOf } from './name.ts'
import { roomSchema } from './room.ts'
import { storeySchema, type Storey } from './storey.ts'

export const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: nameSchema
})

/** A saved Home with its Storeys. */
export interface Home extends z.infer<typeof homeSchema> {
  id: string
  slug: string
  storeys: Storey[]
}

interface Named {
  name: string
}

/**
 * A list in which no two items share a Name, reporting each item whose Name an earlier one holds. The check runs even
 * when an item has issues of its own, so every issue is reported at once; it skips an item without a usable name.
 */
const withUniqueNames = <TItem extends z.ZodType<Named>>(item: TItem) =>
  z.array(item).superRefine(
    (items, context) => {
      const slugs = new Set<string>()
      for (const [i, value] of items.entries()) {
        const name: unknown = (value as Partial<Named> | null)?.name
        if (typeof name !== 'string') continue
        const slug = slugOf(name)
        if (slugs.has(slug)) context.addIssue({ code: 'custom', path: [i, 'name'], message: 'nameMustBeUnique' })
        slugs.add(slug)
      }
    },
    { when: () => true }
  )

/**
 * A Home with all its Storeys and their Rooms, before any of them is saved. Its Rooms still accept an id, as
 * `roomSchema` transforms and so cannot omit it: a caller that saves them anew drops it.
 */
export const wholeHomeSchema = homeSchema.omit({ id: true }).extend({
  storeys: withUniqueNames(storeySchema.omit({ id: true }).extend({ rooms: withUniqueNames(roomSchema) }))
})

export type WholeHome = z.infer<typeof wholeHomeSchema>
