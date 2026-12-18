/**
 * Lints probe files against .oxlintrc.json, for the tests that pin what its rules report: `lint-boundary.test.ts` for
 * the boundaries of the domain layer and the geometry library, `oxlint-plugin.test.ts` for the rules of its plugin.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'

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

const root = join(import.meta.dirname, '..')

/**
 * Lints `source` as a file at `path` under `src/`, with the repo's config copied into a temporary directory. Oxlint runs
 * from `src/`, as an editor may, so a rule that reads the working directory instead of the file's path fails here.
 */
export const lint = (path: string, source: string): Diagnostic[] => {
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

/** The lines that `rule` reports when they make up a file at `path`. */
export const reportedLines = (path: string, rule: string, lines: string[]): string[] =>
  lint(path, lines.join('\n'))
    .filter(({ code }) => code === rule)
    .map(({ labels }) => lines[labels[0].span.line - 1])
