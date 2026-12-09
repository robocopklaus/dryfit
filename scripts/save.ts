import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { roomSchema, storeySchema } from '../src/domain/index.ts'
import { db, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'

/**
 * Saves a document that names its parent under the key, as saving takes the parent's id apart from the document. A
 * missing or invalid parent id is reported with every issue the schema finds in the rest.
 */
const withParent =
  (key: string, schema: z.ZodType, save: (parentId: string, input: unknown) => Promise<string>) =>
  (document: unknown): Promise<string> => {
    const { [key]: parentId, ...rest } = z.looseObject({}).parse(document)
    const parent = z.uuid().safeParse(parentId)
    if (parent.success) return save(parent.data, rest)
    const parentIssues = parent.error.issues.map(issue => ({ ...issue, path: [key] }))
    throw new z.ZodError([...parentIssues, ...(schema.safeParse(rest).error?.issues ?? [])])
  }

const saves = {
  home: saveHome,
  storey: withParent('homeId', storeySchema, saveStorey),
  room: withParent('storeyId', roomSchema, saveRoom)
}

try {
  const kind = z.enum(['home', 'storey', 'room']).parse(process.argv[2])
  console.log(await saves[kind](JSON.parse(readFileSync(0, 'utf8'))))
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query hides why, such as a database that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
