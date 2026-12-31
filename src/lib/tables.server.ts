import { customType, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { WholeHome } from '../domain/index.ts'

interface Bytes {
  data: Uint8Array<ArrayBuffer>
}

/** Drizzle's own `blob` turns the bytes SQLite gives into a `Buffer`. */
const bytes = customType<Bytes>({ dataType: () => 'blob' })

/** The type of `document` is the one it was saved with: Drizzle sees no change to it, so its ticket converts it. */
export const home = sqliteTable('home', {
  slug: text().primaryKey(),
  name: text().notNull(),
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
