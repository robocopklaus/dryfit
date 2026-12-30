import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Asserts that the `pnpm screenshot` run of the process deleted its files, its database among them. */
export const assertDropped = (pid: number | undefined): void =>
  assert.ok(!existsSync(join(tmpdir(), `dryfit-screenshot-${pid}`)))
