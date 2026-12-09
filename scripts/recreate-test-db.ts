import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { databaseUrl, db } from '../src/lib/db.server.ts'
import { recreateDatabase } from './recreate-database.ts'

/** Recreates the test database on every run, so tests start empty and every migration is applied from scratch. */
export const globalSetup = async (): Promise<void> => {
  const name = new URL(databaseUrl).pathname.slice(1)
  if (!name.endsWith('_test')) throw new Error(`Refusing to recreate "${name}": not a test database`)
  await recreateDatabase(databaseUrl)
  await migrate(db, { migrationsFolder: 'drizzle' })
  await db.$client.end()
}
