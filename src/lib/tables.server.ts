import { sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
import type { RoomGeometry } from '../domain/index.ts'

// Apart from db.server.ts, as drizzle-kit loads this file with a CommonJS loader that cannot open a connection.

const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`)

export const home = pgTable('home', {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  groundLevel: integer('ground_level')
})

export const storey = pgTable(
  'storey',
  {
    id: id(),
    homeId: uuid('home_id')
      .notNull()
      .references(() => home.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    name: text().notNull(),
    elevation: integer().notNull()
  },
  ({ homeId, slug }) => [unique().on(homeId, slug)]
)

export const room = pgTable(
  'room',
  {
    id: id(),
    storeyId: uuid('storey_id')
      .notNull()
      .references(() => storey.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    name: text().notNull(),
    geometry: jsonb().$type<RoomGeometry>().notNull()
  },
  ({ storeyId, slug }) => [unique().on(storeyId, slug)]
)
