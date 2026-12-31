/**
 * Opens one database in two processes at the same moment, 12 times for each kind of pending migration, and prints how
 * often one failed and how often the migration was applied twice.
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { text } from 'node:stream/consumers'

const layer = JSON.stringify(import.meta.resolve('../src/lib/db.server.ts'))
const domain = JSON.stringify(import.meta.resolve('../src/domain/index.ts'))
const migrator = JSON.stringify(import.meta.resolve('drizzle-orm/node-sqlite/migrator'))

/** Opens the database at the time, with all but the database layer loaded before, and returns what it printed as an error. */
const open = async (cwd: string, time: number): Promise<string> => {
  const code = `await import(${domain}); await import(${migrator}); while (Date.now() < ${time}); await import(${layer})`
  const child = spawn(process.execPath, ['--input-type=module', '--eval', code], {
    cwd,
    // oxlint-disable-next-line node/no-process-env -- the child needs the whole environment
    env: { ...process.env, DATABASE_FILE: 'race.db' },
    stdio: ['ignore', 'ignore', 'pipe']
  })
  const [errors] = await Promise.all([text(child.stderr), once(child, 'exit')])
  return /(?:duplicate column|already exists|is locked)[^\n]*/.exec(errors)?.[0] ?? (errors && 'another error')
}

const kinds = {
  'a new file': undefined,
  'a column added': 'alter table home add extra text',
  'a table added': 'create table extra (id text) strict',
  'documents converted': "update home set name = name || '!'"
}

for (const [kind, sql] of Object.entries(kinds)) {
  const runs = await Promise.all(
    Array.from({ length: 3 }, async () => {
      const results: string[] = []
      for (let run = 0; run < 4; run++) {
        const directory = mkdtempSync(join(tmpdir(), 'dryfit-race-'))
        cpSync('drizzle', join(directory, 'drizzle'), { recursive: true })
        if (sql !== undefined) {
          await open(directory, 0)
          const database = new DatabaseSync(join(directory, 'race.db'))
          database.exec(`insert into home values ('flat', 'Flat', '{}')`)
          database.close()
          const pending = join(directory, 'drizzle/99991231000000_pending')
          mkdirSync(pending)
          writeFileSync(join(pending, 'migration.sql'), sql)
        }
        const time = Date.now() + 1200
        const errors = await Promise.all([open(directory, time), open(directory, time)])
        const database = new DatabaseSync(join(directory, 'race.db'))
        const applied = database
          .prepare('select name from __drizzle_migrations group by name having count(*) > 1')
          .all()
        database.close()
        rmSync(directory, { recursive: true })
        results.push(errors.find(Boolean) ?? (applied.length > 0 ? 'applied twice' : 'fine'))
      }
      return results
    })
  )
  const counts: Record<string, number> = {}
  for (const result of runs.flat()) counts[result] = (counts[result] ?? 0) + 1
  console.log(kind, counts)
}
