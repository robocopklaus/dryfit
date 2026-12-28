import { and, asc, eq, getTableColumns, inArray, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { z } from 'zod'
import {
  slugOf,
  type Home,
  type RoomGeometry,
  type SavedFurnishing,
  type SavedProduct,
  type SavedRoom,
  type WholeHome
} from '../domain/index.ts'
import type { ProductModels } from './product-models.server.ts'
import { furnishing, home, product, room, storey } from './tables.server.ts'

export const databaseUrl = z
  .url({ protocol: /^postgres(ql)?$/, error: 'Set DATABASE_URL to a Postgres URL, such as in .env (see .env.example)' })
  .parse(process.env.DATABASE_URL)

export const db = drizzle({ connection: { url: databaseUrl, onnotice: () => {} } })

/** Fails the typecheck where a field that is no part of a Room's geometry would be saved with it, such as its Name. */
type GeometryOnly<TFields> = { [TKey in keyof TFields]: TKey extends keyof RoomGeometry ? unknown : never }

interface Inserted {
  id: string
}

const insertedId = ([row]: Inserted[]): string => {
  if (!row) throw new Error('The database returned no row for an insert')
  return row.id
}

/**
 * Saves a whole Home, which the caller has validated, with the bytes of its Products' models, in the order of the
 * Products, in place of any Home saved under its Name. What the database refuses throws and leaves that one as it was.
 */
export const saveHome = async (
  { products = [], storeys, ...homeFields }: WholeHome,
  models: ProductModels['models']
): Promise<void> => {
  const slug = slugOf(homeFields.name)
  await db.transaction(async transaction => {
    await transaction.delete(home).where(eq(home.slug, slug))
    const homeId = insertedId(
      await transaction
        .insert(home)
        .values({ slug, ...homeFields })
        .returning({ id: home.id })
    )
    for (const [i, { model: _path, ...fields }] of products.entries())
      await transaction.insert(product).values({ homeId, slug: slugOf(fields.name), ...fields, model: models[i] })
    for (const { rooms, ...storeyFields } of storeys) {
      const storeyId = insertedId(
        await transaction
          .insert(storey)
          .values({ homeId, slug: slugOf(storeyFields.name), ...storeyFields })
          .returning({ id: storey.id })
      )
      for (const {
        name,
        floorFinish,
        wallFinish,
        ceilingFinish,
        chosenFurnishing,
        furnishings = [],
        ...geometry
      } of rooms) {
        const roomId = insertedId(
          await transaction
            .insert(room)
            .values({
              storeyId,
              slug: slugOf(name),
              name,
              geometry: geometry satisfies GeometryOnly<typeof geometry>,
              floorFinish,
              wallFinish,
              ceilingFinish,
              chosenFurnishing
            })
            .returning({ id: room.id })
        )
        for (const fields of furnishings)
          await transaction.insert(furnishing).values({ roomId, slug: slugOf(fields.name), ...fields })
      }
    }
  })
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
 * criterion still loads, leaving out a Finish or a Chosen Furnishing it has none of.
 */
const toRoom = (
  { id, slug, name, geometry, floorFinish, wallFinish, ceilingFinish, chosenFurnishing }: typeof room.$inferSelect,
  furnishings: SavedFurnishing[]
): SavedRoom => ({
  id,
  slug,
  name,
  ...geometry,
  ...(floorFinish === null ? {} : { floorFinish }),
  ...(wallFinish === null ? {} : { wallFinish }),
  ...(ceilingFinish === null ? {} : { ceilingFinish }),
  ...(chosenFurnishing === null ? {} : { chosenFurnishing }),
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
