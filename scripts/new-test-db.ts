import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Gives the tests an empty database of their own, which goes once they are done. */
const directory = mkdtempSync(join(tmpdir(), 'dryfit-test-'))
export const globalSetup = (): void => {
  // oxlint-disable-next-line node/no-process-env -- the test processes inherit it
  process.env.DATABASE_FILE = join(directory, 'dryfit.db')
}
export const globalTeardown = (): void => rmSync(directory, { recursive: true, force: true })
