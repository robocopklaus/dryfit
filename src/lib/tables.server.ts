import { customType, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { WholeHome } from '../domain/index.ts'

interface Bytes {
  data: Uint8Array<ArrayBuffer>
}

/** Drizzle's own `blob` gives a `Buffer`, not a `Uint8Array`. */
const bytes = customType<Bytes>({ dataType: () => 'blob' })

export const home = sqliteTable('home', {
  slug: text().primaryKey(),
  name: text().notNull(),
  // Drizzle sees no change to this type: any but a new optional field needs a migration of its own (ADR 0002).
  document: text({ mode: 'json' }).$type<WholeHome>().notNull()
})

export const model = sqliteTable(
  'model',
  {
    homeSlug: text('home_slug')
      .notNull()
      .references(() => home.slug, { onDelete: 'cascade' }),
    productSlug: text('product_slug').notNull(),
    bytes: bytes().notNull()
  },
  table => [primaryKey({ columns: [table.homeSlug, table.productSlug] })]
)
