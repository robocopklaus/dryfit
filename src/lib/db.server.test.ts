import { databaseFile } from '../../scripts/own-database.ts'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { newDirectory } from '../../scripts/new-directory.ts'
import { kitchen, kitchenDiner } from '../../scripts/sample-data.ts'
import { sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import { sampleHome } from '../../scripts/sample-home.ts'
import { type Product, type Room, savedHomeOf, type WholeHome } from '../domain/index.ts'
import { loadHome, loadHomes, loadModel, saveHome } from './db.server.ts'

interface TestName {
  name: string
  slug: string
}

/** A name no other test uses, as no two Homes share a name, with its slug. */
const testName = (): TestName => {
  const key = randomUUID()
  return { name: `Test home ${key}`, slug: `test-home-${key}` }
}

/** A Home whose only Storey, its ground floor, holds the Rooms. */
const homeWith = (name: string, products: Product[], ...rooms: Room[]): WholeHome => ({
  name,
  products,
  storeys: [{ name: 'Ground floor', elevation: 0, rooms }]
})

const [sideboard, armchair] = sampleProducts
assert.ok(sideboard && armchair)

/** The bytes of a model, which the database keeps as they are, whatever they hold. */
const model = Uint8Array.of(0x67, 0x6c, 0x54, 0x46, 0, 1, 2, 255)

test('a Home and the models of its Products load as saved', () => {
  const { name, slug } = testName()
  const home = { ...sampleHome, name }

  saveHome(
    home,
    sampleProducts.map(product => (product === sideboard ? model : undefined))
  )

  assert.deepEqual(loadHome(slug), savedHomeOf(home))
  assert.deepEqual(loadModel(slug, 'sideboard'), model)
  assert.equal(loadModel(slug, 'armchair'), undefined)
  assert.equal(loadModel(slug, 'dresser'), undefined)
})

test('a Home saved again under its Name, or one that differs only in case and punctuation, leaves nothing of the one before', () => {
  const { name, slug } = testName()
  const furnished = {
    ...homeWith(name, [sideboard, armchair], { ...kitchen, furnishings: [sideboards] }),
    groundLevel: -300
  }

  for (const newName of [name, `${name.toUpperCase()}!`]) {
    const home = homeWith(newName, [armchair], kitchenDiner)
    saveHome(furnished, [model, undefined])

    saveHome(home, [undefined])

    assert.deepEqual(loadHome(slug), savedHomeOf(home))
    assert.equal(loadModel(slug, 'sideboard'), undefined)
    assert.deepEqual(
      loadHomes().filter(saved => saved.slug === slug),
      [{ slug, name: newName }]
    )
  }
})

test('a save that fails once the Home saved before is deleted leaves that one and its models as they were', () => {
  const { name, slug } = testName()
  const home = homeWith(name, [sideboard], kitchen)
  saveHome(home, [model])

  // Two models under one Name, which no validated Home has.
  assert.throws(
    () => saveHome(homeWith(name, [armchair, armchair], kitchenDiner), [model, model]),
    (error: Error) => /UNIQUE constraint failed/.test(String(error.cause))
  )

  assert.deepEqual(loadHome(slug), savedHomeOf(home))
  assert.deepEqual(loadModel(slug, 'sideboard'), model)
})

test('a Home loads as it was while another connection is in the middle of saving a large model', () => {
  const { name, slug } = testName()
  const home = homeWith(name, [sideboard], kitchen)
  saveHome(home, [model])
  const other = new DatabaseSync(databaseFile)
  try {
    other.exec('begin immediate')
    // 20 MB, more than SQLite keeps in memory, so it writes to its files before the save ends.
    other.prepare('update model set bytes = ? where home_slug = ?').run(new Uint8Array(20_000_000), slug)

    assert.deepEqual(loadHome(slug), savedHomeOf(home))
    assert.deepEqual(loadModel(slug, 'sideboard'), model)
  } finally {
    other.close()
  }
})

test('every Home loads with its slug and Name, ordered by Name', () => {
  const villa = testName()
  const flat = { name: `Attic flat ${villa.name}`, slug: `attic-flat-${villa.slug}` }
  saveHome(homeWith(villa.name, []), [])
  saveHome(homeWith(flat.name, []), [])

  // The other tests' Homes lie in the same database.
  const homes = loadHomes().filter(({ slug }) => slug.endsWith(villa.slug))

  assert.deepEqual(homes, [flat, villa])
})

test('a file from before the migrations keeps its Homes and their models, also when a migration builds the table of the Homes anew', () => {
  const file = join(newDirectory(), 'dryfit.db')
  const old = new DatabaseSync(file)
  old.exec(`
    create table home (slug text primary key, name text not null, document text not null) strict;
    create table model (
      home_slug text not null references home on delete cascade,
      product_slug text not null,
      bytes blob not null,
      primary key (home_slug, product_slug)
    ) strict;
    insert into home values ('flat', 'Flat', '{"name":"Flat","storeys":[]}');
    insert into model values ('flat', 'sideboard', x'01');
  `)
  old.close()
  // A directory with the migrations and one more, as the database layer takes them from the working directory.
  const directory = newDirectory()
  cpSync('drizzle', join(directory, 'drizzle'), { recursive: true })
  const rebuild = join(directory, 'drizzle/99991231000000_rebuild')
  mkdirSync(rebuild)
  writeFileSync(
    join(rebuild, 'migration.sql'),
    [
      'create table new_home (slug text primary key, name text, document text not null) strict',
      'insert into new_home select * from home',
      'drop table home',
      'alter table new_home rename to home'
    ].join(';\n--> statement-breakpoint\n')
  )

  const code = `
    const { loadHomes, loadModel } = await import(${JSON.stringify(import.meta.resolve('./db.server.ts'))})
    console.log(JSON.stringify([loadHomes(), [...loadModel('flat', 'sideboard') ?? []]]))
  `
  const output = execFileSync(process.execPath, ['--input-type=module', '--eval', code], {
    cwd: directory,
    // oxlint-disable-next-line node/no-process-env -- the child needs the whole environment
    env: { ...process.env, DATABASE_FILE: file },
    encoding: 'utf8'
  })

  assert.deepEqual(JSON.parse(output), [[{ slug: 'flat', name: 'Flat' }], [1]])
})
