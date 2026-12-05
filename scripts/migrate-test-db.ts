import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'

export const globalSetup = async (): Promise<void> => {
  const db = drizzle({ connection: { url: process.env.DATABASE_URL, onnotice: () => {} } })
  await migrate(db, { migrationsFolder: 'drizzle' })
  await db.$client.end()
}
