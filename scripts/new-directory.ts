/** Directories tests write into, deleted when the process of the test file ends, even when a test fails. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = mkdtempSync(join(tmpdir(), 'dryfit-test-'))
process.on('exit', () => rmSync(root, { recursive: true, force: true }))

/** A new, empty directory for a test to write into. */
export const newDirectory = (): string => mkdtempSync(join(root, 'directory-'))
