/**
 * Lints probe files against .oxlintrc.json, so the boundaries of the domain layer, the geometry library and the files that
 * only run on the server stay where docs/adr/0002-layers.md draws them.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { lint } from './lint-probe.ts'

interface Issue {
  specifier: string
  message: string
}

const nodeBuiltinRule = 'import(no-nodejs-modules)'
const browserMessage = 'The domain layer and the geometry library must run in the browser (CODING_STANDARDS.md).'
const outsideMessage =
  'The domain layer imports from outside itself only the geometry library through its index.ts, and the geometry library imports nothing through ../ or @/.'
const databaseMessage = 'Domain tests run without a database (CODING_STANDARDS.md).'
const outsideTestsMessage = 'Domain tests import nothing from outside the domain layer but scripts/.'
const outsideGeometryTestsMessage = 'Geometry library tests import nothing from outside the geometry library.'
const throughIndexMessage = 'Import the domain layer through its index.ts.'
const throughGeometryIndexMessage = 'Import the geometry library through its index.ts.'

const issues = (message: string, ...specifiers: string[]): Issue[] =>
  specifiers.map(specifier => ({ specifier, message }))

/** The specifier a file one directory deeper, in `tests/`, writes for the same file. */
const deeper = (specifier: string): string =>
  specifier.startsWith('./') ? `../${specifier.slice(2)}` : specifier.startsWith('../') ? `../${specifier}` : specifier

const sorted = (list: Issue[]): Issue[] =>
  list.toSorted((a, b) => `${a.specifier} ${a.message}`.localeCompare(`${b.specifier} ${b.message}`))

/** Lints a file at `path` that imports each specifier on its own line, and asserts every issue. */
const assertIssues = (path: string, specifiers: string[], expected: Issue[]): void => {
  const actual = lint(path, specifiers.map(specifier => `import '${specifier}'\n`).join(''))
    .filter(({ code }) => code !== 'import(no-unassigned-import)')
    .map(({ code, help, labels }) => ({
      specifier: specifiers[labels[0].span.line - 1],
      message: code === nodeBuiltinRule ? code : help
    }))
  assert.deepEqual(sorted(actual), sorted(expected))
}

const serverOnly = [
  'drizzle-orm',
  'drizzle-orm/pg-core',
  'postgres',
  '@tanstack/react-start/server',
  '@tanstack/react-start/server-entry',
  './room.server.ts',
  '../lib/db.server.ts'
]

const specifiers = [
  'zod',
  './index.ts',
  './room.ts',
  'node:fs',
  'fs',
  ...serverOnly,
  '../lib/geometry/index.ts',
  '@/lib/geometry/index.ts',
  '../lib/geometry/plane.ts',
  '@/lib/geometry/plane.ts',
  '../lib/utils.ts',
  '@/lib/utils.ts',
  '../../scripts/sample-data.ts'
]

test('domain code imports only itself, the geometry library and packages that run in the browser', () => {
  assertIssues('src/domain/probe.ts', specifiers, [
    ...issues(nodeBuiltinRule, 'node:fs', 'fs'),
    ...issues(browserMessage, ...serverOnly),
    ...issues(
      outsideMessage,
      '../lib/db.server.ts',
      '../lib/geometry/plane.ts',
      '@/lib/geometry/plane.ts',
      '../lib/utils.ts',
      '@/lib/utils.ts',
      '../../scripts/sample-data.ts'
    )
  ])
})

test('domain tests import the layer through its index.ts, and may also import Node built-ins and the test material in scripts/', () => {
  assertIssues('src/domain/tests/probe.test.ts', specifiers.map(deeper), [
    ...issues(databaseMessage, ...serverOnly.map(deeper)),
    ...issues(throughIndexMessage, '../room.ts', '../room.server.ts'),
    ...issues(
      outsideTestsMessage,
      ...[
        '../lib/db.server.ts',
        '../lib/geometry/index.ts',
        '@/lib/geometry/index.ts',
        '../lib/geometry/plane.ts',
        '@/lib/geometry/plane.ts',
        '../lib/utils.ts',
        '@/lib/utils.ts'
      ].map(deeper)
    )
  ])
})

const geometryServerOnly = [...serverOnly.filter(specifier => specifier !== '../lib/db.server.ts'), '../db.server.ts']

const geometrySpecifiers = [
  'zod',
  'clipper2-ts',
  './plane.ts',
  'node:fs',
  'fs',
  ...geometryServerOnly,
  '../utils.ts',
  '@/lib/utils.ts',
  '../../domain/index.ts',
  '@/domain/index.ts'
]

const geometryOutside = [
  '../db.server.ts',
  '../utils.ts',
  '@/lib/utils.ts',
  '../../domain/index.ts',
  '@/domain/index.ts'
]

test('the geometry library imports only packages that run in the browser and nothing from the domain layer', () => {
  assertIssues('src/lib/geometry/probe.ts', geometrySpecifiers, [
    ...issues(nodeBuiltinRule, 'node:fs', 'fs'),
    ...issues(browserMessage, ...geometryServerOnly),
    ...issues(outsideMessage, ...geometryOutside)
  ])
})

test('geometry library tests import the library through its index.ts, and may also import Node built-ins', () => {
  assertIssues(
    'src/lib/geometry/tests/probe.test.ts',
    ['../index.ts', ...geometrySpecifiers.map(deeper)],
    [
      ...issues(browserMessage, ...geometryServerOnly.map(deeper)),
      ...issues(outsideGeometryTestsMessage, ...geometryOutside.map(deeper)),
      ...issues(throughGeometryIndexMessage, '../plane.ts', '../room.server.ts')
    ]
  )
})

test('a test beside the code of the domain layer or the geometry library is linted as that code, so it lies in tests/', () => {
  for (const path of ['src/domain/probe.test.ts', 'src/lib/geometry/probe.test.ts']) {
    assertIssues(path, ['node:test'], issues(nodeBuiltinRule, 'node:test'))
  }
})

test('code outside the domain layer imports it and the geometry library through their index.ts', () => {
  assertIssues(
    'src/lib/probe.ts',
    [
      'node:fs',
      'drizzle-orm',
      '@tanstack/react-start/server',
      './db.server.ts',
      '../../scripts/sample-data.ts',
      '../domain/index.ts',
      '@/domain/index.ts',
      '../domain/room.ts',
      '@/domain/room.ts',
      './geometry/index.ts',
      '@/lib/geometry/index.ts',
      './geometry/plane.ts',
      '@/lib/geometry/plane.ts'
    ],
    [
      ...issues(nodeBuiltinRule, 'node:fs'),
      ...issues(throughIndexMessage, '../domain/room.ts', '@/domain/room.ts'),
      ...issues(throughGeometryIndexMessage, './geometry/plane.ts', '@/lib/geometry/plane.ts')
    ]
  )
})

test('only a file that carries .server. in its name, or a test, imports Node built-ins', () => {
  for (const path of ['src/routes/probe.tsx', 'src/components/probe.tsx'])
    assertIssues(path, ['node:fs'], issues(nodeBuiltinRule, 'node:fs'))
  for (const path of ['src/lib/probe.server.ts', 'src/routes/-probe.server.tsx', 'src/routes/-probe.test.ts'])
    assertIssues(path, ['node:fs'], [])
})
