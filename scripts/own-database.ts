/**
 * Gives the test file that imports it a database of its own, deleted when its process ends. It comes before every other
 * import of the file, as the database layer opens the file `DATABASE_FILE` names as it loads. The scripts a test runs
 * inherit it.
 */
import { join } from 'node:path'
import { newDirectory } from './new-directory.ts'

export const databaseFile = join(newDirectory(), 'dryfit.db')
// oxlint-disable-next-line node/no-process-env -- the database layer reads the file's path from it
process.env.DATABASE_FILE = databaseFile
