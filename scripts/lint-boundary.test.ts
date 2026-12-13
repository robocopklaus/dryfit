/**
 * Lints probe files against .oxlintrc.json, so the domain layer's boundary, and where it raises a custom issue, stay
 * where CODING_STANDARDS.md draws them, a link styled as a button stays a link, a boolean's name starts with a boolean
 * prefix, and a file beside a route serves only its own directory.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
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
const nodeBuiltinRule = 'import(no-nodejs-modules)'
const browserMessage = 'The domain layer and the geometry library must run in the browser (CODING_STANDARDS.md).'
const outsideMessage =
  'The domain layer imports from outside itself only the geometry library through its index.ts, and the geometry library imports nothing through ../ or @/ (CODING_STANDARDS.md).'
const databaseMessage = 'Domain tests run without a database (CODING_STANDARDS.md).'
const outsideTestsMessage =
  'Domain tests import nothing from outside the domain layer but scripts/ (CODING_STANDARDS.md).'
const throughIndexMessage = 'Import the domain layer through its index.ts (CODING_STANDARDS.md).'
const throughGeometryIndexMessage = 'Import the geometry library through its index.ts (CODING_STANDARDS.md).'

const issues = (message: string, ...specifiers: string[]): Issue[] =>
  specifiers.map(specifier => ({ specifier, message }))

const sorted = (list: Issue[]): Issue[] =>
  list.toSorted((a, b) => `${a.specifier} ${a.message}`.localeCompare(`${b.specifier} ${b.message}`))

/**
 * Lints `source` as a file at `path` under `src/`, with the repo's config copied into a temporary directory. Oxlint runs
 * from `src/`, as an editor may, so a rule that reads the working directory instead of the file's path fails here.
 */
const lint = (path: string, source: string): Diagnostic[] => {
  const dir = mkdtempSync(join(tmpdir(), 'lint-boundary-'))
  try {
    const config: object = JSON.parse(readFileSync(join(root, '.oxlintrc.json'), 'utf8'))
    const plugin = join(root, 'scripts/oxlint-plugin.ts')
    // Type-aware rules need the repo's tsconfig and play no part in the boundary.
    writeFileSync(join(dir, '.oxlintrc.json'), JSON.stringify({ ...config, jsPlugins: [plugin], options: {} }))
    mkdirSync(join(dir, dirname(path)), { recursive: true })
    writeFileSync(join(dir, path), source)
    const oxlint = join(root, 'node_modules/.bin/oxlint')
    const src = join(dir, 'src')
    const args = ['-c', '../.oxlintrc.json', '--format', 'json', relative(src, join(dir, path))]
    const { stdout } = spawnSync(oxlint, args, { cwd: src, encoding: 'utf8' })
    const { diagnostics }: Report = JSON.parse(stdout)
    return diagnostics
  } finally {
    rmSync(dir, { recursive: true })
  }
}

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

test('domain tests may also import Node built-ins and the test material in scripts/', () => {
  assertIssues('src/domain/probe.test.ts', specifiers, [
    ...issues(databaseMessage, ...serverOnly),
    ...issues(
      outsideTestsMessage,
      '../lib/db.server.ts',
      '../lib/geometry/index.ts',
      '@/lib/geometry/index.ts',
      '../lib/geometry/plane.ts',
      '@/lib/geometry/plane.ts',
      '../lib/utils.ts',
      '@/lib/utils.ts'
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

const geometryOutsideIssues = issues(
  outsideMessage,
  '../db.server.ts',
  '../utils.ts',
  '@/lib/utils.ts',
  '../../domain/index.ts',
  '@/domain/index.ts'
)

test('the geometry library imports only packages that run in the browser and nothing from the domain layer', () => {
  assertIssues('src/lib/geometry/probe.ts', geometrySpecifiers, [
    ...issues(nodeBuiltinRule, 'node:fs', 'fs'),
    ...issues(browserMessage, ...geometryServerOnly),
    ...geometryOutsideIssues
  ])
})

test('geometry library tests may also import Node built-ins', () => {
  assertIssues('src/lib/geometry/probe.test.ts', geometrySpecifiers, [
    ...issues(browserMessage, ...geometryServerOnly),
    ...geometryOutsideIssues
  ])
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
      ...issues(throughIndexMessage, '../domain/room.ts', '@/domain/room.ts'),
      ...issues(throughGeometryIndexMessage, './geometry/plane.ts', '@/lib/geometry/plane.ts')
    ]
  )
})

const customIssueRule = 'dryfit(custom-issue-from-criteria)'
const customIssueLines = [
  "context.addIssue('someKey')",
  "context.addIssue({ code: 'custom', path: [], message: 'someKey' })",
  "context.addIssue({ path: [], message: 'someKey' })",
  'schema.refine(isValid)',
  'z.custom(isValid)',
  'context.addIssue({ ...issue })',
  "context.addIssue({ code: 'too_small', origin: 'number', minimum: 0, input: -1 })",
  'z.custom()'
]

/** The lines that `rule` reports when they make up a file at `path`. */
const reportedLines = (path: string, rule: string, lines: string[]): string[] =>
  lint(path, lines.join('\n'))
    .filter(({ code }) => code === rule)
    .map(({ labels }) => lines[labels[0].span.line - 1])

/** The lines of `customIssueLines` that raise a custom issue in a file at `path`. */
const customIssuesAt = (path: string): string[] => reportedLines(path, customIssueRule, customIssueLines)

test('the domain layer raises a custom issue only where it checks the criteria of a Room, a Storey or a Home', () => {
  assert.deepEqual(customIssuesAt('src/domain/probe.ts'), customIssueLines.slice(0, 5))
  for (const path of ['src/domain/room.ts', 'src/domain/storey.ts', 'src/domain/home.ts'])
    assert.deepEqual(customIssuesAt(path), [])
  assert.deepEqual(customIssuesAt('src/lib/probe.ts'), [])
})

const linkAsButtonRule = 'dryfit(link-styled-as-button)'
const buttonLines = [
  'void (<Button render={<Link to="/" />} />)',
  'void (<Button render={<a href="/" />} />)',
  'void (<Button render={props => <Link {...props} to="/" />} />)',
  'void (<Button {...props} render={<span />} />)',
  'void (<Button render={<span />} />)',
  'void (<BreadcrumbLink render={<Link to="/" />} />)',
  'void (<Link to="/" className={buttonVariants()} />)'
]

test('a link styled as a button is a Link with buttonVariants, not a Button rendering a link', () => {
  assert.deepEqual(reportedLines('src/components/probe.tsx', linkAsButtonRule, buttonLines), buttonLines.slice(0, 3))
  // shadcn's own components may render a link through a Button.
  assert.deepEqual(reportedLines('src/components/ui/probe.tsx', linkAsButtonRule, buttonLines), [])
})

const booleanPrefixRule = 'dryfit(boolean-prefix)'
const booleanLines = [
  'const typed: boolean = f()',
  'const returned = (): boolean => f()',
  "const compared = path.at(-2) === 'rooms'",
  'const contained = key in record',
  'const negated = !f()',
  "const mayHoldStair = path.at(-2) === 'fixtures' || path.at(-2) === 'rooms'",
  'const nested = a < b && (!c || d instanceof E)',
  'const wrapped = (a === b)',
  "const isCompared = path.at(-2) === 'rooms'",
  'const { held } = { held: a === b }',
  'const sum = a + b',
  'const opposite = -a',
  'const fallback = a === b || c',
  'const defaulted = a ?? b === c'
]

test('a name for a boolean, annotated or evident from its value, starts with a boolean prefix', () => {
  assert.deepEqual(reportedLines('src/lib/probe.ts', booleanPrefixRule, booleanLines), booleanLines.slice(0, 8))
})

const colocatedRule = 'dryfit(colocated-import)'
const colocatedLines = [
  "import './-same-level.tsx'",
  "import '../-level-above.tsx'",
  "import './-folder/file.tsx'",
  "import '@/routes/a/-level-above.tsx'",
  "import './c/-level-below.tsx'",
  "import './c/-folder/file.tsx'",
  "import '../../d/-elsewhere.tsx'",
  "import '@/routes/d/-elsewhere.tsx'",
  "export * from './c/-level-below.tsx'",
  "export { x } from '../../d/-elsewhere.tsx'",
  "void import('./c/-level-below.tsx')",
  "export * from './-same-level.tsx'",
  "void import('../-level-above.tsx')",
  "import '@/components/link-list.tsx'",
  "import 'react'"
]

test('a file whose name starts with - is imported only from its own directory or below it', () => {
  assert.deepEqual(
    reportedLines('src/routes/a/b/probe.tsx', colocatedRule, colocatedLines),
    colocatedLines.slice(4, 11)
  )
})
