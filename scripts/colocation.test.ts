/**
 * Checks that each file in `src/components/` and each `-` file beside a route lies where CODING_STANDARDS.md's
 * Colocation section places it: in the nearest directory of the route tree that holds every file using it, or in
 * `src/components/` where that directory is `src/routes/`. `dryfit/colocated-import` already reports one that lies too
 * low; this reports one that lies too high, or that nothing uses any more.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import test from 'node:test'

/** A file one of the files outside the layers imports, and the directory it counts that user in. */
interface Use {
  file: string
  place: string
}

interface Misplacement {
  file: string
  expected: string
}

const root = join(import.meta.dirname, '..')
const src = join(root, 'src')
const routes = join(src, 'routes')
const components = join(src, 'components')
const ui = join(components, 'ui')

const sourcesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join(dir, file))

/** The files an import, an `export … from` or an `import()` in `file` names by a relative or `@/` path. */
const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)]
    .map(([, specifier]) => specifier)
    .filter(specifier => specifier.startsWith('.') || specifier.startsWith('@/'))
    .map(specifier => (specifier.startsWith('@/') ? join(src, specifier.slice(2)) : join(dirname(file), specifier)))

const isPlaced = (file: string): boolean =>
  (file.startsWith(components + sep) && !file.startsWith(ui + sep)) ||
  (file.startsWith(routes + sep) && basename(file).startsWith('-'))

/** The directory a file uses code from, as far as placing that code goes: a component counts as `src/routes/`. */
const placeOf = (file: string): string => (file.startsWith(components + sep) ? routes : dirname(file))

const isWithin = (dir: string, ancestor: string): boolean => {
  const path = relative(ancestor, dir)
  return path !== '..' && !path.startsWith(`..${sep}`)
}

const commonAncestor = (dirs: string[]): string =>
  dirs.reduce((ancestor, dir) => {
    let common = ancestor
    while (!isWithin(dir, common)) common = dirname(common)
    return common
  })

const misplacements = (): Misplacement[] => {
  const files = [...sourcesIn(routes), ...sourcesIn(components)].filter(file => !file.startsWith(ui + sep))
  const users = files
    .filter(file => !file.includes('.test.'))
    .flatMap(user => importsOf(user).map((file): Use => ({ file, place: placeOf(user) })))
  return files.filter(isPlaced).flatMap(file => {
    const places = users.filter(user => user.file === file).map(({ place }) => place)
    const ancestor = places.length ? commonAncestor(places) : undefined
    const expected = ancestor === routes ? components : ancestor
    return expected === dirname(file)
      ? []
      : [{ file: relative(root, file), expected: expected ? relative(root, expected) : 'no user' }]
  })
}

test('code outside the layers lies in the nearest directory of the route tree that holds every file using it', () => {
  assert.deepEqual(misplacements(), [])
})
