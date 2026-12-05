import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { db } from '../src/db.ts'

export const globalSetup = async (): Promise<void> => {
  await migrate(db, { migrationsFolder: 'drizzle' })
  await db.$client.end()
}
