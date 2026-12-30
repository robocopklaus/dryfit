/**
 * Keeps `CLAUDE.md`, `CODING_STANDARDS.md` and `docs/agents/` from growing without anyone noticing: a retro adds a rule
 * more readily than it takes one out. `GLOSSARY.md`, the ADRs and the README have no limit, as they grow with DryFit
 * itself, nor has the run-dryfit skill, as it is a manual.
 */
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { root } from './source-files.ts'

const wordLimit = 5550

test('the rules for agents stay within their word limit', () => {
  const words = globSync(['CLAUDE.md', 'CODING_STANDARDS.md', 'docs/agents/**/*.md'], { cwd: root })
    .flatMap(file => readFileSync(join(root, file), 'utf8').split(/\s+/))
    .filter(Boolean).length
  assert.ok(
    words <= wordLimit,
    `The rules for agents hold ${words} words, over their limit of ${wordLimit}: take out or shorten a rule, or raise the limit and give the reason in the PR. A rule may go when a check enforces all of it, which you try with a probe first, when it repeats the code or another rule, or when an agent acts the same without it; one in doubt stays (#473).`
  )
})
