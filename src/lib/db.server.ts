import { and, asc, eq, getTableColumns, inArray, sql, type SQL } from 'drizzle-orm'
import type { AnyPgColumn, PgInsertValue, PgTable, PgUpdateSetSource } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/postgres-js'
import { z } from 'zod'
import {
  furnishingSchema,
  homeSchema,
  productSchema,
  roomSchema,
  slugOf,
  storeySchema,
  type Home,
  type RoomGeometry,
  type SavedFurnishing,
  type SavedProduct,
  type SavedRoom
} from '../domain/index.ts'
import { furnishing, home, product, room, storey } from './tables.server.ts'

export const databaseUrl = z
  .url({ protocol: /^postgres(ql)?$/, error: 'Set DATABASE_URL to a Postgres URL, such as in .env (see .env.example)' })
  .parse(process.env.DATABASE_URL)

export const db = drizzle({ connection: { url: databaseUrl, onnotice: () => {} } })

/** The database, or a transaction on it, that a save or delete runs in. */
export type Executor = Pick<typeof db, 'insert' | 'update' | 'delete'>

interface Found {
  id: string
}

const foundId = (kind: string, id: string | undefined, [found]: Found[]): string => {
  if (!found) throw new Error(`There is no ${kind} with id ${id}`)
  return found.id
}

/** What a table's id column holds: a string, never null. */
interface IdConfig {
  data: string
  notNull: true
}

/** A table whose rows carry an id. */
interface TableWithId extends PgTable {
  id: AnyPgColumn<IdConfig>
}

/**
 * Inserts a row into the table or, given an id, replaces the row with that id under the parent `inParent` names,
 * rejecting an id no row there has. Returns its id.
 */
const saveRow = async <TTable extends TableWithId>(
  kind: string,
  table: TTable,
  id: string | undefined,
  values: PgInsertValue<TTable> & PgUpdateSetSource<TTable>,
  executor: Executor,
  inParent?: SQL
): Promise<string> => {
  const returning = { id: table.id }
  return foundId(
    kind,
    id,
    id
      ? await executor
          .update(table)
          .set(values)
          .where(and(eq(table.id, id), inParent))
          .returning(returning)
      : await executor.insert(table).values(values).returning(returning)
  )
}

/** Creates a Home, or replaces the one with the given id. Returns its id. */
export const saveHome = async (input: unknown, executor: Executor = db): Promise<string> => {
  const { id, ...fields } = homeSchema.parse(input)
  // Null, not left out, so a Home saved again without a Ground level loses the one it had.
  const values = { slug: slugOf(fields.name), ...fields, groundLevel: fields.groundLevel ?? null }
  return saveRow('Home', home, id, values, executor)
}

/**
 * Creates a Storey in the Home with the given id, or replaces the Storey with the id it carries, which must name one in
 * that Home. Returns its id.
 */
export const saveStorey = async (homeId: string, input: unknown, executor: Executor = db): Promise<string> => {
  const { id, ...fields } = storeySchema.parse(input)
  const values = { homeId, slug: slugOf(fields.name), ...fields }
  return saveRow('Storey', storey, id, values, executor, eq(storey.homeId, homeId))
}

/**
 * Creates a Product in the Home with the given id, or replaces the Product with the id it carries, which must name one
 * in that Home, with its model's bytes, which the scripts read from the path it gives. Returns its id.
 */
export const saveProduct = async (
  homeId: string,
  input: unknown,
  modelBytes?: Uint8Array<ArrayBuffer>,
  executor: Executor = db
): Promise<string> => {
  const { id, model: _path, ...fields } = productSchema.parse(input)
  // Null or false, not left out, so a Product saved again without a Brand, a Clearance, a colour or a model loses the one
  // it had, and one saved again without a flag, such as being cut to the Ceiling, loses that too.
  const values = {
    homeId,
    slug: slugOf(fields.name),
    ...fields,
    canStandInClearance: fields.canStandInClearance ?? false,
    isCutToCeiling: fields.isCutToCeiling ?? false,
    brand: fields.brand ?? null,
    clearance: fields.clearance ?? null,
    colour: fields.colour ?? null,
    model: modelBytes ?? null
  }
  return saveRow('Product', product, id, values, executor, eq(product.homeId, homeId))
}

/** Fails the typecheck where a field that is no part of a Room's geometry would be saved with it, such as its Name. */
type GeometryOnly<TFields> = { [TKey in keyof TFields]: TKey extends keyof RoomGeometry ? unknown : never }

/**
 * Validates a Room, then creates it in the Storey with the given id, or replaces the Room with the id it carries, which
 * must name one in that Storey. Returns its id. The Furnishings it lists are left out, as they are saved apart.
 */
export const saveRoom = async (storeyId: string, input: unknown, executor: Executor = db): Promise<string> => {
  const { id, name, floorFinish, wallFinish, ceilingFinish, furnishings, ...geometry } = roomSchema.parse(input)
  // Null, not left out, so a Room saved again without a Finish loses the one it had.
  const values = {
    storeyId,
    slug: slugOf(name),
    name,
    geometry: geometry satisfies GeometryOnly<typeof geometry>,
    floorFinish: floorFinish ?? null,
    wallFinish: wallFinish ?? null,
    ceilingFinish: ceilingFinish ?? null
  }
  return saveRow('Room', room, id, values, executor, eq(room.storeyId, storeyId))
}

/**
 * Creates a Furnishing in the Room with the given id, or replaces the Furnishing with the id it carries, which must name
 * one in that Room. Returns its id. Whether its Pieces name Products of the Home and edges of the Room is checked with
 * the whole Home.
 */
export const saveFurnishing = async (roomId: string, input: unknown, executor: Executor = db): Promise<string> => {
  const { id, ...fields } = furnishingSchema.parse(input)
  const values = { roomId, slug: slugOf(fields.name), ...fields }
  return saveRow('Furnishing', furnishing, id, values, executor, eq(furnishing.roomId, roomId))
}

/** A Product's columns but its model's bytes, which only `loadModel` loads, and whether it has a model. */
const { model: modelColumn, ...productColumns } = getTableColumns(product)
const productSelection = { ...productColumns, hasModel: sql<boolean>`${modelColumn} is not null` }

interface ProductRow extends Omit<typeof product.$inferSelect, 'model'> {
  hasModel: boolean
}

/**
 * Reshapes a row into a Product without validating it again, leaving out a Brand, a Clearance or a colour it has none of,
 * and that it may stand in the Clearance of others or is cut to the Ceiling where that does not hold.
 */
const toProduct = ({
  homeId: _homeId,
  brand,
  clearance,
  colour,
  canStandInClearance,
  isCutToCeiling,
  ...fields
}: ProductRow): SavedProduct => ({
  ...fields,
  ...(brand === null ? {} : { brand }),
  ...(clearance === null ? {} : { clearance }),
  ...(colour === null ? {} : { colour }),
  ...(canStandInClearance ? { canStandInClearance } : {}),
  ...(isCutToCeiling ? { isCutToCeiling } : {})
})

/** Reshapes a row into a Furnishing without validating it again. */
const toFurnishing = ({ roomId: _roomId, ...fields }: typeof furnishing.$inferSelect): SavedFurnishing => fields

/**
 * Reshapes a row into a Room with its Furnishings without validating it again, so a Room saved under a looser
 * criterion still loads, leaving out a Finish it has none of.
 */
const toRoom = (
  { id, slug, name, geometry, floorFinish, wallFinish, ceilingFinish }: typeof room.$inferSelect,
  furnishings: SavedFurnishing[]
): SavedRoom => ({
  id,
  slug,
  name,
  ...geometry,
  ...(floorFinish === null ? {} : { floorFinish }),
  ...(wallFinish === null ? {} : { wallFinish }),
  ...(ceilingFinish === null ? {} : { ceilingFinish }),
  furnishings
})

/** Loads every Home without its Products and Storeys, ordered by name. */
export const loadHomes = (): Promise<Omit<Home, 'products' | 'storeys'>[]> =>
  db.select({ id: home.id, slug: home.slug, name: home.name }).from(home).orderBy(asc(home.name))

/**
 * Loads the Home with the given slug, its Products ordered by name, its Storeys by elevation, each Storey's Rooms by
 * name and each Room's Furnishings by name, or undefined when there is none.
 */
export const loadHome = async (slug: string): Promise<Home | undefined> => {
  const [homeRow] = await db.select().from(home).where(eq(home.slug, slug))
  if (!homeRow) return undefined
  const { groundLevel, ...homeFields } = homeRow
  const storeyRows = await db
    .select({ id: storey.id, slug: storey.slug, name: storey.name, elevation: storey.elevation })
    .from(storey)
    .where(eq(storey.homeId, homeRow.id))
    .orderBy(asc(storey.elevation))
  const storeyIds = storeyRows.map(storeyRow => storeyRow.id)
  const roomRows = await db.select().from(room).where(inArray(room.storeyId, storeyIds)).orderBy(asc(room.name))
  const furnishingRows = await db
    .select()
    .from(furnishing)
    .where(
      inArray(
        furnishing.roomId,
        roomRows.map(roomRow => roomRow.id)
      )
    )
    .orderBy(asc(furnishing.name))
  const productRows = await db
    .select(productSelection)
    .from(product)
    .where(eq(product.homeId, homeRow.id))
    .orderBy(asc(product.name))
  return {
    ...homeFields,
    ...(groundLevel === null ? {} : { groundLevel }),
    products: productRows.map(toProduct),
    storeys: storeyRows.map(storeyRow => ({
      ...storeyRow,
      rooms: roomRows
        .filter(({ storeyId }) => storeyId === storeyRow.id)
        .map(roomRow => toRoom(roomRow, furnishingRows.filter(({ roomId }) => roomId === roomRow.id).map(toFurnishing)))
    }))
  }
}

/** Loads the model of the Product with the given slug in the Home with the given slug, or undefined without one. */
export const loadModel = async (
  homeSlug: string,
  productSlug: string
): Promise<Uint8Array<ArrayBuffer> | undefined> => {
  const [row] = await db
    .select({ model: product.model })
    .from(product)
    .innerJoin(home, eq(product.homeId, home.id))
    .where(and(eq(home.slug, homeSlug), eq(product.slug, productSlug)))
  return row?.model ?? undefined
}

/** Deletes the Home with the given id, with its Products, its Storeys, their Rooms and their Furnishings. */
export const deleteHome = async (id: string, executor: Executor = db): Promise<void> => {
  foundId('Home', id, await executor.delete(home).where(eq(home.id, id)).returning({ id: home.id }))
}
