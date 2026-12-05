import { drizzle } from 'drizzle-orm/postgres-js'
import { z } from 'zod'

export const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ }).parse(process.env.DATABASE_URL)

export const db = drizzle({ connection: { url: databaseUrl, onnotice: () => {} } })
