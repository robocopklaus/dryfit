/** The source files the tests of the repo's structure read, and what they name in an import. */
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const root = join(import.meta.dirname, '..')
export const src = join(root, 'src')

export const sourcesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join(dir, file))

/** The file a relative or `@/` specifier in the file names. */
export const fileNamed = (specifier: string, file: string): string =>
  specifier.startsWith('@/') ? join(src, specifier.slice(2)) : join(dirname(file), specifier)
