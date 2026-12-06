import { sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import type { RoomGeometry } from '../domain/index.ts'

// Apart from db.server.ts, as drizzle-kit loads this file with a CommonJS loader that cannot open a connection.

const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`)

export const home = pgTable('home', {
  id: id(),
  name: text().notNull()
})

export const storey = pgTable('storey', {
  id: id(),
  homeId: uuid('home_id')
    .notNull()
    .references(() => home.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  elevation: integer().notNull()
})

export const room = pgTable('room', {
  id: id(),
  storeyId: uuid('storey_id')
    .notNull()
    .references(() => storey.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  geometry: jsonb().$type<RoomGeometry>().notNull()
})
