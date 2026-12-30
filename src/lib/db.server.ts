import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { byName, type Home, savedHomeOf, slugOf, type WholeHome } from '../domain/index.ts'
import type { ProductModels } from './product-models.server.ts'

const file = z
  .string()
  // SQLite opens a temporary database for an empty path, which would lose every Home.
  .min(1, 'Set DATABASE_FILE to the path of a file, or leave it out for data/dryfit.db')
  .default('data/dryfit.db')
  .parse(process.env.DATABASE_FILE)
mkdirSync(dirname(file), { recursive: true })
/** A second save waits up to `timeout` milliseconds for the first, where SQLite would fail at once. */
const db = new DatabaseSync(file, { timeout: 5000 })
// WAL, so a page loads while a Home is saved.
db.exec(`
  pragma journal_mode = wal;
  create table if not exists home (slug text primary key, name text not null, document text not null) strict;
  create table if not exists model (
    home_slug text not null references home on delete cascade,
    product_slug text not null,
    bytes blob not null,
    primary key (home_slug, product_slug)
  ) strict;
`)

/**
 * Saves a whole Home, which the caller has validated, with the bytes of its Products' models, in the order of the
 * Products, in place of any Home saved under its Name. What the database refuses throws and leaves that one as it was.
 */
export const saveHome = (home: WholeHome, models: ProductModels['models']): void => {
  const slug = slugOf(home.name)
  db.exec('begin immediate')
  try {
    db.prepare('delete from home where slug = ?').run(slug)
    db.prepare('insert into home (slug, name, document) values (?, ?, ?)').run(slug, home.name, JSON.stringify(home))
    const insertModel = db.prepare('insert into model (home_slug, product_slug, bytes) values (?, ?, ?)')
    for (const [i, { name }] of (home.products ?? []).entries()) {
      const bytes = models[i]
      if (bytes) insertModel.run(slug, slugOf(name), bytes)
    }
    db.exec('commit')
  } catch (error) {
    // Some errors, such as a full disk, end the transaction themselves; rolling back again would hide them.
    if (db.isTransaction) db.exec('rollback')
    throw error
  }
}

const homeRows = z.array(z.object({ slug: z.string(), name: z.string() }))

/** Loads every Home without its Products and Storeys, ordered by Name. */
export const loadHomes = (): Pick<Home, 'slug' | 'name'>[] =>
  homeRows.parse(db.prepare('select slug, name from home').all()).toSorted(byName)

const documentRow = z.object({ document: z.string() }).optional()

/**
 * Loads the Home with the given slug as the pages show it, or undefined when there is none. It is not validated again,
 * so a Home saved under a looser criterion still loads.
 */
export const loadHome = (slug: string): Home | undefined => {
  const row = documentRow.parse(db.prepare('select document from home where slug = ?').get(slug))
  if (!row) return undefined
  const home: WholeHome = JSON.parse(row.document)
  return savedHomeOf(home)
}

const modelRow = z.object({ bytes: z.instanceof(Uint8Array<ArrayBuffer>) }).optional()

/** Loads the model of the Product with the given slug in the Home with the given slug, or undefined without one. */
export const loadModel = (homeSlug: string, productSlug: string): Uint8Array<ArrayBuffer> | undefined =>
  modelRow.parse(
    db.prepare('select bytes from model where home_slug = ? and product_slug = ?').get(homeSlug, productSlug)
  )?.bytes
