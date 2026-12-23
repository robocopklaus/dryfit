/**
 * Checks that every export of the `index.ts` that is the domain layer's or the geometry library's only public interface
 * (CODING_STANDARDS.md) is imported from it somewhere, its tests included, so one that lost its last user is dropped.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

const root = join(import.meta.dirname, '..')

/** The names a braced list imports or exports, without `type` and without what each is renamed to. */
const namesIn = (list: string): string[] =>
  list
    .split(',')
    .map(name =>
      name
        .trim()
        .replace(/^type /, '')
        .replace(/ as .*/, '')
    )
    .filter(Boolean)

/** The names the file imports in braces from the index. */
const importedFrom = (index: string, file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/import (?:type )?\{([^}]*)\} from '([^']+)'/g)]
    .filter(
      ([, , path = '']) =>
        resolve(path.startsWith('@/') ? join(root, 'src') : dirname(file), path.replace(/^@\//, '')) === index
    )
    .flatMap(([, list = '']) => namesIn(list))

const files = ['src', 'scripts'].flatMap(directory =>
  readdirSync(join(root, directory), { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join(root, directory, file))
)

for (const path of ['src/domain/index.ts', 'src/lib/geometry/index.ts'])
  test(`every export of ${path} is imported from it`, () => {
    const index = join(root, path)
    const exported = [...readFileSync(index, 'utf8').matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(
      ([, list = '']) => namesIn(list)
    )
    const imported = new Set(files.flatMap(file => importedFrom(index, file)))
    assert.notEqual(exported.length, 0)
    assert.deepEqual(
      exported.filter(name => !imported.has(name)),
      []
    )
  })
