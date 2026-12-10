import { asc, eq, inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { z } from 'zod'
import { homeSchema, roomSchema, slugOf, storeySchema, type Home, type SavedRoom } from '../domain/index.ts'
import { home, room, storey } from './tables.server.ts'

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

/** Creates a Home, or replaces the one with the given id. Returns its id. */
export const saveHome = async (input: unknown, executor: Executor = db): Promise<string> => {
  const { id, ...fields } = homeSchema.parse(input)
  // Null, not left out, so a Home saved again without a Ground level loses the one it had.
  const values = { slug: slugOf(fields.name), ...fields, groundLevel: fields.groundLevel ?? null }
  const returning = { id: home.id }
  return foundId(
    'Home',
    id,
    id
      ? await executor.update(home).set(values).where(eq(home.id, id)).returning(returning)
      : await executor.insert(home).values(values).returning(returning)
  )
}

/** Creates a Storey in the Home with the given id, or replaces the Storey with the id it carries. Returns its id. */
export const saveStorey = async (homeId: string, input: unknown, executor: Executor = db): Promise<string> => {
  const { id, ...fields } = storeySchema.parse(input)
  const values = { homeId, slug: slugOf(fields.name), ...fields }
  const returning = { id: storey.id }
  return foundId(
    'Storey',
    id,
    id
      ? await executor.update(storey).set(values).where(eq(storey.id, id)).returning(returning)
      : await executor.insert(storey).values(values).returning(returning)
  )
}

/**
 * Validates a Room, then creates it in the Storey with the given id, or replaces the Room with the id it carries.
 * Returns its id.
 */
export const saveRoom = async (storeyId: string, input: unknown, executor: Executor = db): Promise<string> => {
  const { id, name, ...geometry } = roomSchema.parse(input)
  const values = { storeyId, slug: slugOf(name), name, geometry }
  const returning = { id: room.id }
  return foundId(
    'Room',
    id,
    id
      ? await executor.update(room).set(values).where(eq(room.id, id)).returning(returning)
      : await executor.insert(room).values(values).returning(returning)
  )
}

/** Reshapes a row into a Room without validating it again, so a Room saved under a looser criterion still loads. */
const toRoom = ({ id, slug, name, geometry }: typeof room.$inferSelect): SavedRoom => ({ id, slug, name, ...geometry })

/** Loads every Home without its Storeys, ordered by name. */
export const loadHomes = (): Promise<Omit<Home, 'storeys'>[]> =>
  db.select({ id: home.id, slug: home.slug, name: home.name }).from(home).orderBy(asc(home.name))

/** Loads the Home with the given slug, its Storeys ordered by elevation and each Storey's Rooms by name, or undefined when there is none. */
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
  return {
    ...homeFields,
    ...(groundLevel === null ? {} : { groundLevel }),
    storeys: storeyRows.map(storeyRow => ({
      ...storeyRow,
      rooms: roomRows.filter(({ storeyId }) => storeyId === storeyRow.id).map(toRoom)
    }))
  }
}

/** Deletes the Home with the given id, with its Storeys and their Rooms. */
export const deleteHome = async (id: string, executor: Executor = db): Promise<void> => {
  foundId('Home', id, await executor.delete(home).where(eq(home.id, id)).returning({ id: home.id }))
}
