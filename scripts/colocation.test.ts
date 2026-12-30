/**
 * Checks that each file in `src/components/` and each `-` file beside a route lies where CODING_STANDARDS.md's
 * Colocation section places it: in the nearest directory of the route tree that holds every file using it, or in
 * `src/components/` where that directory is `src/routes/`; a file in a `-` folder lies in that folder, so it is reported
 * too, as the section places files, not folders. `dryfit/colocated-import` already reports one that lies too low; this
 * reports one that lies too high, or that nothing uses any more, and any file of a prototype, which lint checks less
 * strictly and which stays on its `prototype/<name>` branch.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import test from 'node:test'
import { fileNamed, root, sourcesIn, src } from './source-files.ts'

/** A file some source file imports, and the directory that importing file counts as. */
interface Use {
  imported: string
  place: string
}

interface Misplacement {
  file: string
  expected: string
}

const routes = join(src, 'routes')
const components = join(src, 'components')
const ui = join(components, 'ui')

/** The files an import, an `export … from` or an `import()` in `file` names by a relative or `@/` path. */
const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)]
    .map(([, specifier]) => specifier)
    .filter(specifier => specifier.startsWith('.') || specifier.startsWith('@/'))
    .map(specifier => fileNamed(specifier, file))

const isTest = (file: string): boolean => file.includes('.test.')

/** A component, or a file under a route whose name, or that of a folder it lies in, starts with `-`; not a test. */
const isPlaced = (file: string): boolean =>
  !isTest(file) &&
  ((file.startsWith(components + sep) && !file.startsWith(ui + sep)) ||
    (file.startsWith(routes + sep) &&
      relative(routes, file)
        .split(sep)
        .some(part => part.startsWith('-'))))

/**
 * The directory a file counts as when it uses code: its own for a file under `src/routes/`, and `src/routes/` for
 * any other, such as a component or `src/router.tsx`.
 */
const placeOf = (file: string): string => (file.startsWith(routes + sep) ? dirname(file) : routes)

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
  const files = sourcesIn(src)
  const uses = files
    .filter(file => !isTest(file))
    .flatMap(user => importsOf(user).map((imported): Use => ({ imported, place: placeOf(user) })))
  return files.filter(isPlaced).flatMap(file => {
    const places = uses.filter(({ imported }) => imported === file).map(({ place }) => place)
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

test('no file of a prototype lies in src/', () => {
  assert.deepEqual(
    sourcesIn(src)
      .filter(file => basename(file).startsWith('-prototype-'))
      .map(file => relative(root, file)),
    []
  )
})
