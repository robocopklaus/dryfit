/**
 * Checks that every export of the `index.ts` that is the domain layer's or the geometry library's only public interface
 * (docs/adr/0002-layers.md) is imported from it somewhere, its tests included, so one that lost its last user is dropped.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileNamed, root, sourcesIn, src } from './source-files.ts'

/** The names in a braced list, without `type`. */
const namesIn = (list = ''): string[] =>
  list
    .split(',')
    .map(name => name.trim().replace(/^type /, ''))
    .filter(Boolean)

const files = [src, join(root, 'scripts')].flatMap(sourcesIn)

for (const path of ['src/domain/index.ts', 'src/lib/geometry/index.ts'])
  test(`every export of ${path} is imported from it`, () => {
    const index = join(root, path)
    const lines = readFileSync(index, 'utf8')
    // The check reads braced lists alone.
    assert.doesNotMatch(lines, /^export (?!(?:type )?\{)/m)
    const exported = [...lines.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(([, list]) => namesIn(list))
    const imported = new Set(
      files.flatMap(file =>
        [...readFileSync(file, 'utf8').matchAll(/import (?:type )?\{([^}]*)\} from '([@.][^']+)'/g)]
          .filter(([, , specifier = '']) => fileNamed(specifier, file) === index)
          .flatMap(([, list]) => namesIn(list).map(name => name.replace(/ as .*/, '')))
      )
    )
    assert.deepEqual(
      exported.filter(name => !imported.has(name.replace(/^.* as /, ''))),
      []
    )
  })
