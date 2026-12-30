import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { savedHomeOf, slugOf, type Home, type WholeHome } from '../domain/index.ts'
import type { ProductModels } from './product-models.server.ts'

const file = process.env.DATABASE_FILE ?? 'data/dryfit.db'
mkdirSync(dirname(file), { recursive: true })
export const db = new DatabaseSync(file, { timeout: 5000 })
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
    db.prepare('insert into home values (?, ?, ?)').run(slug, home.name, JSON.stringify(home))
    const insertModel = db.prepare('insert into model values (?, ?, ?)')
    for (const [i, { name }] of (home.products ?? []).entries()) {
      const bytes = models[i]
      if (bytes) insertModel.run(slug, slugOf(name), bytes)
    }
    db.exec('commit')
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

const homeRows = z.array(z.object({ slug: z.string(), name: z.string() }))

/** Loads every Home without its Products and Storeys, ordered by name. */
export const loadHomes = (): z.infer<typeof homeRows> =>
  homeRows.parse(db.prepare('select slug, name from home order by name').all())

const documentRow = z.object({ document: z.string() }).optional()

/** Loads the Home with the given slug, without validating it again, or undefined when there is none. */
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
