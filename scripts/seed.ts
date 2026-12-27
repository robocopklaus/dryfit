/**
 * `pnpm seed [file] [--to <url>]`: saves the Home in the JSON file, or without one the sample Home, in place of any Home
 * saved under its name, with its Products' models, and prints the path and name of each of its pages. A model's path
 * resolves against the file's directory, or for the sample Home against `scripts/`. An invalid Home, or one whose model
 * is missing, is no GLB or does not measure its Product, is reported with every issue and its path, and nothing is
 * saved. With --to it saves the Home in the DryFit at the URL, given the SEED_TOKEN set there, and prints each page's URL
 * in place of its path: the pages this checkout lists, as that DryFit answers only what became of the Home.
 */
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { type ReadModel, validateHome, type ValidHome } from '../src/lib/product-models.server.ts'
import { modelField, seedAnswerSchema, type SeedResult } from '../src/lib/seed-result.server.ts'
import { readSeedToken } from '../src/lib/seed-token.server.ts'
import { pagesOf } from './home-pages.ts'
import { sampleHome } from './sample-home.ts'

/** Saves the Home in the database `DATABASE_URL` names. */
const seedHere = async ({ home, models }: ValidHome): Promise<SeedResult> => {
  // Imported here, as it needs DATABASE_URL, which seeding into another DryFit does not.
  const { db, saveHome } = await import('../src/lib/db.server.ts')
  try {
    await saveHome(home, models)
    return { outcome: 'saved' }
  } finally {
    await db.$client.end()
  }
}

/** Sends the Home to the DryFit at the URL, which validates it again, and returns what became of it there. */
const seedTo = async (url: string, { home, models }: ValidHome): Promise<SeedResult> => {
  const token = readSeedToken()
  if (token === undefined)
    throw new Error(`Set SEED_TOKEN here, such as in .env (see .env.example), to the one of the DryFit at ${url}`)
  const body = new FormData()
  body.set('home', JSON.stringify(home))
  for (const [i, { model }] of (home.products ?? []).entries()) {
    const bytes = models[i]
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
  return answer
}

/** Prints why the Home was not saved, failing the run. */
const reportInvalid = (invalid: Parameters<typeof z.prettifyError>[0]): void => {
  process.exitCode = 1
  console.error(z.prettifyError(invalid))
}

/** Seeds the Home here, or into the DryFit at the URL, and prints each of its pages, or why it was not saved. */
const seed = async (input: unknown, readModel: ReadModel, url: string | undefined): Promise<void> => {
  const validated = await validateHome(input, readModel)
  if (!validated.isValid) {
    reportInvalid(validated)
    return
  }
  const result = await (url === undefined ? seedHere(validated) : seedTo(url, validated))
  if (result.outcome === 'invalid') reportInvalid(result)
  else
    for (const { path, name } of pagesOf(validated.home))
      console.log(`${url === undefined ? path : new URL(path, url).href} ${name}`)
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
  await seed(home, readModel, to)
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  // A failed query or request hides why, such as a database or DryFit that is down, in its cause.
  if (error instanceof Error && error.cause !== undefined) console.error(error.cause)
  process.exitCode = 1
}
