import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { db, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'

/** Saves a document that names its parent under the key, as saving takes the parent's id apart from the document. */
const withParent =
  (key: string, save: (parentId: string, input: unknown) => Promise<string>) =>
  (document: unknown): Promise<string> => {
    const { [key]: parentId, ...rest } = z.looseObject({ [key]: z.uuid() }).parse(document)
    return save(parentId, rest)
  }

const saves = { home: saveHome, storey: withParent('homeId', saveStorey), room: withParent('storeyId', saveRoom) }

try {
  const kind = z.enum(['home', 'storey', 'room']).parse(process.argv[2])
  console.log(await saves[kind](JSON.parse(readFileSync(0, 'utf8'))))
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  process.exitCode = 1
} finally {
  await db.$client.end()
}
