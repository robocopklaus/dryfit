import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { db } from '../src/db.ts'
import { saveHome, saveRoom, saveStorey } from '../src/home/index.ts'

const saves = { home: saveHome, storey: saveStorey, room: saveRoom }

try {
  const kind = z.enum(['home', 'storey', 'room']).parse(process.argv[2])
  console.log(await saves[kind](JSON.parse(readFileSync(0, 'utf8'))))
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  process.exitCode = 1
} finally {
  await db.$client.end()
}
