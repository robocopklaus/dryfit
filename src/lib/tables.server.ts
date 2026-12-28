import { sql } from 'drizzle-orm'
import { boolean, customType, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
import type { Finish, FloorFinish, Piece, PieceClearance, RoomGeometry, WallFinish } from '../domain/index.ts'

// Apart from db.server.ts, as drizzle-kit loads this file with a CommonJS loader that cannot open a connection.

const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`)

interface Bytes {
  data: Uint8Array<ArrayBuffer>
}

/** Bytes, such as a model's, which drizzle has no column for. */
const bytea = customType<Bytes>({ dataType: () => 'bytea' })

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
    geometry: jsonb().$type<RoomGeometry>().notNull(),
    floorFinish: jsonb('floor_finish').$type<FloorFinish>(),
    wallFinish: jsonb('wall_finish').$type<WallFinish>(),
    ceilingFinish: jsonb('ceiling_finish').$type<Finish>(),
    /** The Name given, not a reference, as a Piece names its Product. */
    chosenFurnishing: text('chosen_furnishing')
  },
  ({ storeyId, slug }) => [unique().on(storeyId, slug)]
)

export const product = pgTable(
  'product',
  {
    id: id(),
    homeId: uuid('home_id')
      .notNull()
      .references(() => home.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    name: text().notNull(),
    brand: text(),
    width: integer().notNull(),
    depth: integer().notNull(),
    height: integer().notNull(),
    clearance: jsonb().$type<PieceClearance>(),
    canStandInClearance: boolean('can_stand_in_clearance').notNull().default(false),
    isCutToCeiling: boolean('is_cut_to_ceiling').notNull().default(false),
    colour: text(),
    model: bytea()
  },
  ({ homeId, slug }) => [unique().on(homeId, slug)]
)

export const furnishing = pgTable(
  'furnishing',
  {
    id: id(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => room.id, { onDelete: 'cascade' }),
    slug: text().notNull(),
    name: text().notNull(),
    pieces: jsonb().$type<Piece[]>().notNull()
  },
  ({ roomId, slug }) => [unique().on(roomId, slug)]
)
