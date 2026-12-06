import { defineConfig } from 'drizzle-kit'
import { z } from 'zod'

process.loadEnvFile()

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/tables.server.ts',
  out: './drizzle',
  dbCredentials: {
    url: z.url({ protocol: /^postgres(ql)?$/ }).parse(process.env.DATABASE_URL)
  }
})
