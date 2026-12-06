/**
 * Lints probe imports against .oxlintrc.json, so the domain layer's boundary
 * stays where CODING_STANDARDS.md draws it.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'

interface Span {
  line: number
}

interface Label {
  span: Span
}

interface Diagnostic {
  code: string
  help: string
  labels: Label[]
}

interface Report {
  diagnostics: Diagnostic[]
}

interface Issue {
  specifier: string
  message: string
}

const root = join(import.meta.dirname, '..')
const nodeBuiltin = 'import(no-nodejs-modules)'
const browser = 'The domain layer must run in the browser (CODING_STANDARDS.md).'
const outside = 'The domain layer imports nothing from outside itself (CODING_STANDARDS.md).'
const database = 'Domain tests run without a database (CODING_STANDARDS.md).'
const outsideTests = 'Domain tests import nothing from outside the domain layer but scripts/ (CODING_STANDARDS.md).'
const throughIndex = 'Import the domain layer through its index.ts (CODING_STANDARDS.md).'

const issues = (message: string, ...specifiers: string[]): Issue[] =>
  specifiers.map(specifier => ({ specifier, message }))

const sorted = (list: Issue[]): Issue[] =>
  list.toSorted((a, b) => `${a.specifier} ${a.message}`.localeCompare(`${b.specifier} ${b.message}`))

/**
 * Lints a file at `path` that imports each specifier on its own line, with the
 * repo's config copied into a temporary directory, and asserts every issue.
 */
const assertIssues = (path: string, specifiers: string[], expected: Issue[]): void => {
  const dir = mkdtempSync(join(tmpdir(), 'lint-boundary-'))
  try {
    const config: object = JSON.parse(readFileSync(join(root, '.oxlintrc.json'), 'utf8'))
    const plugin = join(root, 'scripts/oxlint-plugin.ts')
    // Type-aware rules need the repo's tsconfig and play no part in the boundary.
    writeFileSync(join(dir, '.oxlintrc.json'), JSON.stringify({ ...config, jsPlugins: [plugin], options: {} }))
    mkdirSync(join(dir, dirname(path)), { recursive: true })
    writeFileSync(join(dir, path), specifiers.map(specifier => `import '${specifier}'\n`).join(''))
    const oxlint = join(root, 'node_modules/.bin/oxlint')
    const { stdout } = spawnSync(oxlint, ['--format', 'json', path], { cwd: dir, encoding: 'utf8' })
    const { diagnostics }: Report = JSON.parse(stdout)
    const actual = diagnostics
      .filter(({ code }) => code !== 'import(no-unassigned-import)')
      .map(({ code, help, labels }) => ({
        specifier: specifiers[labels[0].span.line - 1],
        message: code === nodeBuiltin ? code : help
      }))
    assert.deepEqual(sorted(actual), sorted(expected))
  } finally {
    rmSync(dir, { recursive: true })
  }
}

const specifiers = [
  'zod',
  './index.ts',
  'node:fs',
  'fs',
  'drizzle-orm',
  'drizzle-orm/pg-core',
  'postgres',
  '@tanstack/react-start/server',
  '@tanstack/react-start/server-entry',
  './room.server.ts',
  '../lib/db.server.ts',
  '../lib/geometry.ts',
  '@/lib/geometry.ts',
  '../../scripts/sample-data.ts'
]

const serverOnly = [
  'drizzle-orm',
  'drizzle-orm/pg-core',
  'postgres',
  '@tanstack/react-start/server',
  '@tanstack/react-start/server-entry',
  './room.server.ts',
  '../lib/db.server.ts'
]

test('domain code imports only itself and packages that run in the browser', () => {
  assertIssues('src/domain/probe.ts', specifiers, [
    ...issues(nodeBuiltin, 'node:fs', 'fs'),
    ...issues(browser, ...serverOnly),
    ...issues(outside, '../lib/db.server.ts', '../lib/geometry.ts', '@/lib/geometry.ts', '../../scripts/sample-data.ts')
  ])
})

test('domain tests may also import Node built-ins and the sample data in scripts/', () => {
  assertIssues('src/domain/probe.test.ts', specifiers, [
    ...issues(database, ...serverOnly),
    ...issues(outsideTests, '../lib/db.server.ts', '../lib/geometry.ts', '@/lib/geometry.ts')
  ])
})

test('code outside the domain layer imports it through its index.ts', () => {
  assertIssues(
    'src/lib/probe.ts',
    ['../domain/index.ts', '@/domain/index.ts', '../domain/room.ts', '@/domain/room.ts'],
    issues(throughIndex, '../domain/room.ts', '@/domain/room.ts')
  )
})
