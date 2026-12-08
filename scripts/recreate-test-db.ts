import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { databaseUrl, db } from '../src/lib/db.server.ts'

/** Recreates the test database on every run, so tests start empty and every migration is applied from scratch. */
export const globalSetup = async (): Promise<void> => {
  const url = new URL(databaseUrl)
  const name = url.pathname.slice(1)
  if (!name.endsWith('_test')) throw new Error(`Refusing to recreate "${name}": not a test database`)

  url.pathname = '/postgres'
  const server = postgres(url.href, { onnotice: () => {} })
  try {
    await server`drop database if exists ${server(name)} with (force)`
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ECONNREFUSED') {
      // Exit instead of throwing: the test runner would print the driver's stack trace beneath the one line that matters.
      console.error(`Postgres is not reachable on ${url.host}: start it with \`docker compose up -d --wait\``)
      process.exit(1)
    }
    throw error
  }
  await server`create database ${server(name)}`
  await server.end()

  await migrate(db, { migrationsFolder: 'drizzle' })
  await db.$client.end()
}
