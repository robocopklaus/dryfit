/**
 * Checks that every test file that opens the database gets one of its own before anything else is loaded, as without it
 * its Homes would land in the dev database, among the developer's own.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { fileNamed, importsOf, root, sourcesIn, src } from './source-files.ts'

const databaseLayer = join(src, 'lib/db.server.ts')
const ownDatabase = join(root, 'scripts/own-database.ts')
const sources = new Set([src, join(root, 'scripts')].flatMap(sourcesIn))

/** Whether the file loads the database layer or names the seed command's script, itself or through what it imports. */
const isOpeningDatabase = (file: string, seen = new Set<string>()): boolean => {
  if (file === databaseLayer) return true
  // A test may also hold an import of a file that does not exist, in the text of a lint probe.
  if (seen.has(file) || !sources.has(file)) return false
  seen.add(file)
  return (
    /['/]seed\.ts'/.test(readFileSync(file, 'utf8')) ||
    importsOf(file).some(imported => isOpeningDatabase(imported, seen))
  )
}

/** The file the first import of the file names. */
const firstImportOf = (file: string): string => {
  const [, specifier = ''] = /^import [^']*'([^']+)'/m.exec(readFileSync(file, 'utf8')) ?? []
  return fileNamed(specifier, file)
}

test('every test file that loads the database layer or runs the seed command imports scripts/own-database.ts first', () => {
  const opening = [...sources].filter(file => file.endsWith('.test.ts') && isOpeningDatabase(file))
  assert.ok(opening.length > 0)
  assert.deepEqual(
    opening.filter(file => firstImportOf(file) !== ownDatabase).map(file => relative(root, file)),
    []
  )
})
