import assert from 'node:assert/strict'
import { databaseUrl } from '../src/lib/db.server.ts'
import { databaseNames } from './database-server.ts'

/** Asserts that the `pnpm screenshot` run of the process dropped its database. */
export const assertDropped = async (pid: number | undefined): Promise<void> => {
  const database = `dryfit_screenshot_${pid}`
  assert.ok(!(await databaseNames(databaseUrl, database)).includes(database), `${database} is left`)
}
