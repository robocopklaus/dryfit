import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { and, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { migrate } from 'drizzle-orm/node-sqlite/migrator'
import { z } from 'zod'
import { byName, type Home, savedHomeOf, slugOf, type WholeHome } from '../domain/index.ts'
import type { ProductModels } from './product-models.server.ts'
import * as tables from './tables.server.ts'

const file = z
  .string()
  // SQLite opens a temporary database for an empty path, which would lose every Home.
  .min(1, 'Set DATABASE_FILE to the path of a file, or leave it out for data/dryfit.db')
  .default('data/dryfit.db')
  .parse(process.env.DATABASE_FILE)
mkdirSync(dirname(file), { recursive: true })
/**
 * A second save waits up to `timeout` milliseconds for the first, where SQLite would fail at once. Foreign keys are off
 * until the migrations ran: one that builds the table `home` anew drops the old one, which would delete every model. The
 * `PRAGMA foreign_keys=OFF` Drizzle writes into it does nothing, as it runs in a transaction.
 */
const client = new DatabaseSync(file, { timeout: 5000, enableForeignKeyConstraints: false })
const db = drizzle({ client })
// One process at a time: Drizzle reads which migrations are pending before its transaction, so two would apply one twice.
const lock = new DatabaseSync(`${file}-lock`, { timeout: 5000 })
try {
  lock.exec('begin exclusive')
  // WAL, so a page loads while a Home is saved.
  client.exec('pragma journal_mode = wal')
  migrate(db, { migrationsFolder: 'drizzle' })
} finally {
  lock.close()
}
client.exec('pragma foreign_keys = on')

/**
 * Saves a whole Home, which the caller has validated, with the bytes of its Products' models, in the order of the
 * Products, in place of any Home saved under its Name. What the database refuses throws and leaves that one as it was.
 */
export const saveHome = (home: WholeHome, models: ProductModels['models']): void => {
  const slug = slugOf(home.name)
  db.transaction(
    transaction => {
      transaction.delete(tables.home).where(eq(tables.home.slug, slug)).run()
      transaction.insert(tables.home).values({ slug, name: home.name, document: home }).run()
      for (const [i, { name }] of (home.products ?? []).entries()) {
        const bytes = models[i]
        if (bytes)
          transaction
            .insert(tables.model)
            .values({ homeSlug: slug, productSlug: slugOf(name), bytes })
            .run()
      }
    },
    { behavior: 'immediate' }
  )
}

/** Loads every Home without its Products and Storeys, ordered by Name. */
export const loadHomes = (): Pick<Home, 'slug' | 'name'>[] =>
  db.select({ slug: tables.home.slug, name: tables.home.name }).from(tables.home).all().toSorted(byName)

/**
 * Loads the Home with the given slug as the pages show it, or undefined when there is none. It is not validated again,
 * so a Home saved under a looser criterion still loads.
 */
export const loadHome = (slug: string): Home | undefined => {
  const row = db.select({ document: tables.home.document }).from(tables.home).where(eq(tables.home.slug, slug)).get()
  return row && savedHomeOf(row.document)
}

/** Loads the model of the Product with the given slug in the Home with the given slug, or undefined without one. */
export const loadModel = (homeSlug: string, productSlug: string): Uint8Array<ArrayBuffer> | undefined =>
  db
    .select({ bytes: tables.model.bytes })
    .from(tables.model)
    .where(and(eq(tables.model.homeSlug, homeSlug), eq(tables.model.productSlug, productSlug)))
    .get()?.bytes
