import { createHash, timingSafeEqual } from 'node:crypto'
import { saveHome } from './db.server.ts'
import { type ReadModel, validateHome } from './product-models.server.ts'
import { modelField, type SeedAnswer, seedRequestSchema, type SeedResult } from './seed-result.server.ts'

/**
 * Validates a whole Home and its Products' models, then saves it in place of any Home saved under its name. Nothing is
 * saved, and the result says why, when the Home or a model is invalid. A Home the database refuses throws, saving
 * nothing either.
 */
const seedHome = async (input: unknown, readModel: ReadModel): Promise<SeedResult> => {
  const result = await validateHome(input, readModel)
  if (!result.isValid) return { outcome: 'invalid', issues: result.issues }
  await saveHome(result.home, result.models)
  return { outcome: 'saved' }
}

const statuses: Record<SeedAnswer['outcome'], number> = {
  saved: 200,
  invalid: 422,
  noTokenSet: 403,
  wrongToken: 401
}

const answer = (body: SeedAnswer): Response => Response.json(body, { status: statuses[body.outcome] })

const digest = (value: string): Buffer => createHash('sha256').update(value).digest()

/**
 * Seeds the Home a request carries, as `pnpm seed <file> --to <url>` sends it, and answers what became of it. It reads
 * no request without the token, and none at all where no token is set.
 */
export const answerSeed = async (request: Request, token: string | undefined): Promise<Response> => {
  if (token === undefined) return answer({ outcome: 'noTokenSet' })
  // Digests, as they compare in the same time wherever they differ and whatever their length.
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${token}`)))
    return answer({ outcome: 'wrongToken' })
  const form = await request.formData()
  const { home } = seedRequestSchema.parse(Object.fromEntries(form))
  const readModel: ReadModel = async path => {
    const model = form.get(modelField(path))
    if (!(model instanceof File)) throw new Error(`The request holds no model ${path}`)
    return new Uint8Array(await model.arrayBuffer())
  }
  return answer(await seedHome(JSON.parse(home), readModel))
}
