/**
 * `pnpm seed [file] [--to <url>]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home
 * saved under its name, with its Products' models, and prints the path and name of each of its pages. A model's path
 * resolves against the file's directory, or for the sample Home against `scripts/`. An invalid Home, or one whose model
 * is missing, is no GLB or does not measure its Product, is reported with every issue and its path, and nothing is
 * saved. With --to it does all this in the DryFit at the URL, given the SEED_TOKEN set there, and prints each page's URL
 * in place of its path.
 */
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { type ReadModel, validateHome } from '../src/lib/product-models.server.ts'
import { modelField, seedAnswerSchema, type SeedResult } from '../src/lib/seed-result.server.ts'
import { readSeedToken } from '../src/lib/seed-token.server.ts'
import { sampleHome } from './sample-home.ts'

/** Seeds the Home into the database `DATABASE_URL` names. */
const seedHere = async (home: unknown, readModel: ReadModel): Promise<SeedResult> => {
  // Imported here, as they need DATABASE_URL, which seeding into another DryFit does not.
  const { db } = await import('../src/lib/db.server.ts')
  const { seedHome } = await import('../src/lib/seed.server.ts')
  try {
    return await seedHome(home, readModel)
  } finally {
    await db.$client.end()
  }
}

/** Seeds the Home into the DryFit at the URL, which gets no request for a Home or model that is invalid. */
const seedTo = async (url: string, home: unknown, readModel: ReadModel): Promise<SeedResult> => {
  const token = readSeedToken()
  if (token === undefined)
    throw new Error(`Set SEED_TOKEN here, such as in .env (see .env.example), to the one of the DryFit at ${url}`)
  const result = await validateHome(home, readModel)
  if (!result.isValid) return { outcome: 'invalid', issues: result.issues }
  const body = new FormData()
  body.set('home', JSON.stringify(home))
  for (const [i, { model }] of (result.home.products ?? []).entries()) {
    const bytes = result.models[i]
    if (model !== undefined && bytes) body.set(modelField(model), new Blob([bytes]))
  }
  const response = await fetch(new URL('/seed', url), {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body,
    // A redirect, such as from http to https, would turn the request into a GET.
    redirect: 'error'
  })
  const { data: answer } = seedAnswerSchema.safeParse(await response.json().catch(() => undefined))
  if (!answer) throw new Error(`${url} answered ${response.status}, not what became of the Home: its log may say why`)
  if (answer.outcome === 'noTokenSet')
    throw new Error(`The DryFit at ${url} takes no Home, as it has no SEED_TOKEN: set one in its environment`)
  if (answer.outcome === 'wrongToken') throw new Error(`The SEED_TOKEN set here is not the one of the DryFit at ${url}`)
  if (answer.outcome !== 'saved') return answer
  return { ...answer, pages: answer.pages.map(({ name, path }) => ({ name, path: new URL(path, url).href })) }
}

/** Prints each page of the saved Home, or why it was not saved, failing the run. */
const report = (result: SeedResult): void => {
  if (result.outcome === 'saved') {
    for (const { path, name } of result.pages) console.log(`${path} ${name}`)
    return
  }
  process.exitCode = 1
  console.error(z.prettifyError(result))
}

try {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { to: { type: 'string' } } })
  const [file] = z.array(z.string().min(1)).max(1).parse(positionals)
  const to = z
    .url({ protocol: /^https?$/, error: '--to takes the URL of a DryFit' })
    .optional()
    .parse(values.to)
  const home: unknown = file === undefined ? sampleHome : JSON.parse(readFileSync(file, 'utf8'))
  const directory = file === undefined ? import.meta.dirname : dirname(file)
  const readModel: ReadModel = path => readFile(resolve(directory, path))
  report(await (to === undefined ? seedHere(home, readModel) : seedTo(to, home, readModel)))
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query or request hides why, such as a database or DryFit that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
}
