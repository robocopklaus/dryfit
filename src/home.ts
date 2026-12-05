import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from './db.ts'
import { roomSchema, type Room } from './room.ts'
import { home, room, storey } from './schema.ts'

const homeSchema = z.strictObject({
  id: z.uuid().optional(),
  name: z.string().min(1)
})

const storeySchema = z.strictObject({
  id: z.uuid().optional(),
  homeId: z.uuid(),
  name: z.string().min(1),
  elevation: z.int()
})

/** Creates a Home, or replaces the one with the given id. Returns its id. */
export const saveHome = async (input: unknown): Promise<string> => {
  const row = homeSchema.parse(input)
  const [{ id }] = await db
    .insert(home)
    .values(row)
    .onConflictDoUpdate({ target: home.id, set: row })
    .returning({ id: home.id })
  return id
}

/** Creates a Storey, or replaces the one with the given id. Returns its id. */
export const saveStorey = async (input: unknown): Promise<string> => {
  const row = storeySchema.parse(input)
  const [{ id }] = await db
    .insert(storey)
    .values(row)
    .onConflictDoUpdate({ target: storey.id, set: row })
    .returning({ id: storey.id })
  return id
}

/** Validates a Room, then creates it, or replaces the one with the given id. Returns its id. */
export const saveRoom = async (input: unknown): Promise<string> => {
  const { id: inputId, storeyId, name, ...geometry } = roomSchema.parse(input)
  const row = { id: inputId, storeyId, name, geometry }
  const [{ id }] = await db
    .insert(room)
    .values(row)
    .onConflictDoUpdate({ target: room.id, set: row })
    .returning({ id: room.id })
  return id
}

/** Loads the Room with the given id, or undefined when there is none. */
export const loadRoom = async (id: string): Promise<Room | undefined> => {
  const [row] = await db.select().from(room).where(eq(room.id, id))
  return row && { id: row.id, storeyId: row.storeyId, name: row.name, ...row.geometry }
}
