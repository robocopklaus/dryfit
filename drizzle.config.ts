import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'
import { z } from 'zod'

// pnpm check generates migrations without a .env, as in CI.
if (existsSync('.env')) process.loadEnvFile()

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/tables.server.ts',
  out: './drizzle',
  dbCredentials: {
    url: z.url({ protocol: /^postgres(ql)?$/ }).parse(process.env.DATABASE_URL)
  }
})
