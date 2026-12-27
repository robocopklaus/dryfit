import { createHash, timingSafeEqual } from 'node:crypto'
import { hasFurnishing, slugOf } from '../domain/index.ts'
import { saveHome } from './db.server.ts'
import { type ReadModel, validateHome } from './product-models.server.ts'
import { modelField, type Page, type SeedAnswer, seedRequestSchema, type SeedResult } from './seed-result.server.ts'

/**
 * Validates a whole Home and its Products' models, then saves it in place of any Home saved under its name, and returns
 * every page it has. Nothing is saved, and the result says why, when the Home or a model is invalid. A Home the database
 * refuses throws, saving nothing either.
 *
 * The Home's page comes first, then the same cut away above each Storey but the highest, lowest first, and, when one of
 * its Rooms has a Furnishing, the same furnished. Then come each Storey's page in 3D, with its Plan and, when one of its
 * Rooms has a Furnishing, both furnished, followed by its Rooms', each in 3D and with its Plan, both empty and then with
 * each of its Furnishings, followed by the Plan with that one's last Piece picked.
 */
export const seedHome = async (input: unknown, readModel: ReadModel): Promise<SeedResult> => {
  const result = await validateHome(input, readModel)
  if (!result.isValid) return { outcome: 'invalid', issues: result.issues }
  const { home, models } = result
  const homePath = `/homes/${slugOf(home.name)}`
  const pages: Page[] = [
    { name: home.name, path: homePath },
    // Cut away above the highest Storey, the Home shows whole, as on its own page.
    ...home.storeys
      .toSorted((a, b) => a.elevation - b.elevation)
      .slice(0, -1)
      .map(({ name }) => ({ name: `${home.name} up to ${name}`, path: `${homePath}?upTo=${slugOf(name)}` })),
    ...(hasFurnishing(home.storeys.flatMap(storey => storey.rooms))
      ? [{ name: `${home.name} furnished`, path: `${homePath}?furnished=true` }]
      : [])
  ]
  for (const { name, rooms } of home.storeys) {
    const storeyPath = `${homePath}/storeys/${slugOf(name)}`
    pages.push({ name: name, path: storeyPath }, { name: `${name} plan`, path: `${storeyPath}?view=plan` })
    if (hasFurnishing(rooms))
      pages.push(
        { name: `${name} furnished`, path: `${storeyPath}?furnished=true` },
        { name: `${name} plan furnished`, path: `${storeyPath}?view=plan&furnished=true` }
      )
    for (const room of rooms) {
      const roomPath = `${storeyPath}/rooms/${slugOf(room.name)}`
      pages.push({ name: room.name, path: roomPath }, { name: `${room.name} plan`, path: `${roomPath}?view=plan` })
      for (const furnishing of room.furnishings ?? []) {
        const furnishingSlug = slugOf(furnishing.name)
        pages.push(
          { name: `${room.name} with ${furnishing.name}`, path: `${roomPath}?furnishing=${furnishingSlug}` },
          {
            name: `${room.name} plan with ${furnishing.name}`,
            path: `${roomPath}?view=plan&furnishing=${furnishingSlug}`
          }
        )
        const last = furnishing.pieces.length
        if (last > 0)
          pages.push({
            name: `${room.name} plan with ${furnishing.name} piece ${last}`,
            path: `${roomPath}?view=plan&furnishing=${furnishingSlug}&piece=${last}`
          })
      }
    }
  }
  await saveHome(home, models)
  return { outcome: 'saved', pages }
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
