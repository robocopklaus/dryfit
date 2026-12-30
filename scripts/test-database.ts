import { join } from 'node:path'
import { newDirectory } from './new-directory.ts'

// Imported before the database layer, which opens the file as it loads, and inherited by the scripts a test runs.
// oxlint-disable-next-line node/no-process-env -- the database layer reads the file's path from it
process.env.DATABASE_FILE = join(newDirectory(), 'dryfit.db')
