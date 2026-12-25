import handler from '@tanstack/react-start/server-entry'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { db } from '@/lib/db.server.ts'
import { paraglideMiddleware } from '@/paraglide/server.js'

// Only the built app: the dev server's database is shared with other worktrees, whose code may not know a migration yet.
if (import.meta.env.PROD) {
  // srvx takes requests only once this module has loaded.
  await migrate(db, { migrationsFolder: 'drizzle' })
  // srvx closes its server on these signals, but the open connections to Postgres would keep the process running.
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void db.$client.end())
}

export default {
  fetch(req: Request): Promise<Response> {
    return paraglideMiddleware(req, () => handler.fetch(req))
  }
}
