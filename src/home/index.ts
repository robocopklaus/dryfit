import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db.ts'
import { roomSchema, type Room } from './room.ts'
import { home, room, storey } from './tables.ts'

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

interface Saved {
  id: string
}

const savedId = (kind: string, id: string | undefined, [saved]: Saved[]): string => {
  if (!saved) throw new Error(`There is no ${kind} with id ${id}`)
  return saved.id
}

/** Creates a Home, or replaces the one with the given id. Returns its id. */
export const saveHome = async (input: unknown): Promise<string> => {
  const { id, ...values } = homeSchema.parse(input)
  const returning = { id: home.id }
  return savedId(
    'Home',
    id,
    id
      ? await db.update(home).set(values).where(eq(home.id, id)).returning(returning)
      : await db.insert(home).values(values).returning(returning)
  )
}

/** Creates a Storey, or replaces the one with the given id. Returns its id. */
export const saveStorey = async (input: unknown): Promise<string> => {
  const { id, ...values } = storeySchema.parse(input)
  const returning = { id: storey.id }
  return savedId(
    'Storey',
    id,
    id
      ? await db.update(storey).set(values).where(eq(storey.id, id)).returning(returning)
      : await db.insert(storey).values(values).returning(returning)
  )
}

/** Validates a Room, then creates it, or replaces the one with the given id. Returns its id. */
export const saveRoom = async (input: unknown): Promise<string> => {
  const { id, storeyId, name, ...geometry } = roomSchema.parse(input)
  const values = { storeyId, name, geometry }
  const returning = { id: room.id }
  return savedId(
    'Room',
    id,
    id
      ? await db.update(room).set(values).where(eq(room.id, id)).returning(returning)
      : await db.insert(room).values(values).returning(returning)
  )
}

/** Loads the Room with the given id, or undefined when there is none. */
export const loadRoom = async (id: string): Promise<Room | undefined> => {
  const [row] = await db.select().from(room).where(eq(room.id, id))
  return row && { id: row.id, storeyId: row.storeyId, name: row.name, ...row.geometry }
}
