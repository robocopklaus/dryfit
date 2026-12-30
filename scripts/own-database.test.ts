/**
 * Checks that every test file that opens the database gets one of its own before anything else is loaded, as without it
 * its Homes would land in the dev database, among the developer's own.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { fileNamed, root, sourcesIn, src } from './source-files.ts'

const databaseLayer = join(src, 'lib/db.server.ts')
const ownDatabase = join(root, 'scripts/own-database.ts')

/** The files of the repo the file imports, in their order, those of types alone aside. */
const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/^(?:import|export) (?!type )[^']*'([@.][^']+\.tsx?)'/gm)].map(
    ([, specifier = '']) => fileNamed(specifier, file)
  )

/** Whether the file loads the database layer, itself or through what it imports. */
const isLoadingDatabase = (file: string, seen = new Set<string>()): boolean => {
  if (file === databaseLayer) return true
  if (seen.has(file)) return false
  seen.add(file)
  return importsOf(file).some(imported => isLoadingDatabase(imported, seen))
}

test('every test file that loads the database layer or runs the seed command imports scripts/own-database.ts first', () => {
  const opening = [src, join(root, 'scripts')]
    .flatMap(sourcesIn)
    .filter(file => file.endsWith('.test.ts'))
    .filter(file => isLoadingDatabase(file) || /\['scripts\/seed\.ts'/.test(readFileSync(file, 'utf8')))
  assert.ok(opening.length > 0)
  assert.deepEqual(
    opening
      .filter(file => {
        const [, first = ''] = /^import [^']*'([^']+)'/m.exec(readFileSync(file, 'utf8')) ?? []
        return fileNamed(first, file) !== ownDatabase
      })
      .map(file => relative(root, file)),
    []
  )
})
