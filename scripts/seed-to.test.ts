/** `pnpm seed <file> --to <url>` against the handler of `/seed`, served over HTTP as the app serves it. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import { after, test } from 'node:test'
import { serve } from 'srvx'
import { z } from 'zod'
import { slugOf, type WholeHome } from '../src/domain/index.ts'
import { db, loadHome, loadModel, saveHome } from '../src/lib/db.server.ts'
import { answerSeed } from '../src/lib/seed.server.ts'
import { boxOfSize, glbOfBoxes } from './glb-of-boxes.ts'
import { newDirectory } from './new-directory.ts'
import { sampleHome } from './sample-home.ts'

const token = 'a-token-of-this-test'

/** Serves the handler as a DryFit with the token, or without one, until the tests are done, and returns its URL. */
const dryfitWith = async (serverToken: string | undefined): Promise<string> => {
  const server = serve({
    port: 0,
    hostname: 'localhost',
    silent: true,
    fetch: request =>
      new URL(request.url).pathname === '/seed' ? answerSeed(request, serverToken) : new Response(null, { status: 404 })
  })
  await server.ready()
  after(() => server.close(true))
  assert.ok(server.url)
  return server.url
}

const dryfit = await dryfitWith(token)
after(() => db.$client.end())

const directory = newDirectory()
// Beside the files the sample Home is written to, as its Sideboard's model resolves against their directory.
copyFileSync(join(import.meta.dirname, 'sample-sideboard.glb'), join(directory, 'sample-sideboard.glb'))

/** Writes the document to a file of its own and returns its path. */
const fileWith = (document: unknown): string => {
  const file = join(directory, `${randomUUID()}.json`)
  writeFileSync(file, JSON.stringify(document))
  return file
}

interface Run {
  status: number | null
  stdout: string
  stderr: string
}

/**
 * Runs the seed command with the arguments and the token, without a database of its own to reach. It leaves this
 * process free to answer it, as `spawnSync` would not.
 */
const seed = async (args: string[], clientToken: string | undefined = token): Promise<Run> => {
  // oxlint-disable-next-line node/no-process-env -- the child needs the whole environment but these variables
  const env = { ...process.env, DATABASE_URL: undefined, SEED_TOKEN: clientToken }
  const child = spawn(process.execPath, ['scripts/seed.ts', ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  const exited = new Promise<number | null>(resolve => child.once('close', resolve))
  const [stdout, stderr] = await Promise.all([text(child.stdout), text(child.stderr)])
  return { status: await exited, stdout, stderr }
}

/** The sample Home under a name no other test uses, as no two Homes share a name. */
const testHome = (): WholeHome => ({ ...sampleHome, name: `Test home ${randomUUID()}` })

test('seeding to a DryFit saves the Home there with its models and prints the URL and name of each of its pages', async () => {
  const home = testHome()
  const slug = slugOf(home.name)

  const { status, stdout, stderr } = await seed([fileWith(home), '--to', dryfit])

  assert.equal(stderr, '')
  assert.equal(status, 0)
  const lines = stdout.trimEnd().split('\n')
  const homeUrl = new URL(`/homes/${slug}`, dryfit).href
  assert.equal(lines[0], `${homeUrl} ${home.name}`)
  assert.ok(lines.includes(`${homeUrl}/storeys/attic/rooms/study?furnishing=sideboards Study with Sideboards`))
  assert.ok(lines.every(line => line.startsWith(homeUrl)))
  assert.deepEqual(
    (await loadHome(slug))?.storeys.map(({ name }) => name),
    ['Cellar', 'Ground floor', 'Attic']
  )
  assert.deepEqual(await loadModel(slug, 'sideboard'), readFileSync(join(directory, 'sample-sideboard.glb')))
})

/** Asserts the run failed with the report, printed no page and saved no Home. */
const assertRefused = async ({ status, stdout, stderr }: Run, home: WholeHome, report: RegExp): Promise<void> => {
  assert.match(stderr, report)
  assert.equal(stdout, '')
  assert.equal(status, 1)
  assert.equal(await loadHome(slugOf(home.name)), undefined)
}

test('an invalid Home seeded to a DryFit is reported with every issue and its path, and saves nothing', async () => {
  const home = testHome()
  const [cellar, groundFloor] = home.storeys
  assert.ok(cellar && groundFloor)
  const invalid = {
    ...home,
    storeys: [{ ...cellar, name: '' }, groundFloor, { ...groundFloor, elevation: 8000, rooms: [] }]
  }

  const run = await seed([fileWith(invalid), '--to', dryfit])

  await assertRefused(
    run,
    home,
    /^✖ .+\n {2}→ at storeys\[0\]\.name\n✖ nameMustBeUnique\n {2}→ at storeys\[2\]\.name\n$/
  )
})

test('a missing model and one of the wrong size are both reported with their paths, and save nothing', async () => {
  const home = testHome()
  const [first, second] = home.products ?? []
  assert.ok(first && second)
  const products = [
    { ...first, width: first.width + 100, model: 'sample-sideboard.glb' },
    { ...second, model: 'missing.glb' }
  ]

  const run = await seed([
    fileWith({ ...home, products: [...products, ...(home.products ?? []).slice(2)] }),
    '--to',
    dryfit
  ])

  await assertRefused(run, home, /The model measures[^]+at products\[0\]\.model[^]+ENOENT[^]+at products\[1\]\.model/)
})

/** Sends the request to `/seed` itself, past the checks the seed command makes first. */
const post = (body: FormData): Promise<Response> =>
  fetch(new URL('/seed', dryfit), { method: 'POST', headers: { authorization: `Bearer ${token}` }, body })

test('a DryFit checks the Home and its models itself, answering every issue and saving nothing', async () => {
  const home = testHome()
  const wrongHome = new FormData()
  wrongHome.set('home', JSON.stringify({ ...home, storeys: 'none' }))
  const missingModel = new FormData()
  missingModel.set('home', JSON.stringify(home))
  const wrongModel = new FormData()
  wrongModel.set('home', JSON.stringify(home))
  wrongModel.set('model:sample-sideboard.glb', new Blob(['no GLB']))

  for (const [body, path] of [
    [wrongHome, ['storeys']],
    [missingModel, ['products', 0, 'model']],
    [wrongModel, ['products', 0, 'model']]
  ] as const) {
    const response = await post(body)
    assert.equal(response.status, 422)
    const { issues } = z
      .object({ issues: z.array(z.object({ path: z.array(z.unknown()) })) })
      .parse(await response.json())
    assert.deepEqual(
      issues.map(issue => issue.path),
      [path]
    )
  }
  assert.equal(await loadHome(slugOf(home.name)), undefined)
})

test('a value saved in a DryFit past the file keeps the file from being seeded to it, until --replace discards it', async () => {
  const home = testHome()
  const file = fileWith(home)
  const slug = slugOf(home.name)
  await seed([file, '--to', dryfit])
  const saved = await loadHome(slug)
  assert.ok(saved)
  await saveHome({ id: saved.id, name: home.name, groundLevel: -800 })

  const refused = await seed([file, '--to', dryfit])

  assert.equal(
    refused.stderr,
    [
      '✖ The saved value differs',
      '  → at groundLevel',
      '  saved: -800',
      'Copy each saved value into the file, or seed with --replace to discard it.',
      ''
    ].join('\n')
  )
  assert.equal(refused.stdout, '')
  assert.equal(refused.status, 1)
  assert.equal((await loadHome(slug))?.groundLevel, -800)

  const replaced = await seed([file, '--to', dryfit, '--replace'])

  assert.equal(replaced.stderr, '')
  assert.equal(replaced.status, 0)
  assert.equal((await loadHome(slug))?.groundLevel, home.groundLevel)
})

test('without the token of the DryFit nothing is saved, and the report says which side lacks it', async () => {
  const home = testHome()
  const file = fileWith(home)
  const withoutToken = await dryfitWith(undefined)

  await assertRefused(await seed([file, '--to', dryfit], ''), home, /^Error: Set SEED_TOKEN here/)
  await assertRefused(
    await seed([file, '--to', dryfit], 'wrong'),
    home,
    /^Error: The SEED_TOKEN set here is not the one/
  )
  await assertRefused(await seed([file, '--to', withoutToken]), home, /takes no Home, as it has no SEED_TOKEN/)
})

/** The status `/seed` answers a request with the headers that holds no Home. */
const statusOf = async (url: string, headers: HeadersInit): Promise<number> =>
  (await fetch(new URL('/seed', url), { method: 'POST', headers, body: 'no form' })).status

test('a DryFit answers 401 to a missing or wrong token and 403 when it has none, whatever the request holds', async () => {
  const withoutToken = await dryfitWith(undefined)
  assert.equal(await statusOf(dryfit, {}), 401)
  assert.equal(await statusOf(dryfit, { authorization: 'Bearer wrong' }), 401)
  assert.equal(await statusOf(dryfit, { authorization: token }), 401)
  assert.equal(await statusOf(withoutToken, {}), 403)
  assert.equal(await statusOf(withoutToken, { authorization: 'Bearer ' }), 403)
  assert.equal(await statusOf(withoutToken, { authorization: 'Bearer undefined' }), 403)
})

test('a token no header can carry is reported without printing it', async () => {
  const home = testHome()

  const run = await seed([fileWith(home), '--to', dryfit], 'sécret token')

  await assertRefused(run, home, /Set SEED_TOKEN to letters and digits/)
  assert.doesNotMatch(run.stderr, /cret token/)
})

test('a server that is no DryFit is reported with what it answered', async () => {
  const home = testHome()
  const other = serve({ port: 0, hostname: 'localhost', silent: true, fetch: () => new Response('<p>Hello</p>') })
  await other.ready()
  after(() => other.close(true))
  assert.ok(other.url)

  await assertRefused(
    await seed([fileWith(home), '--to', other.url]),
    home,
    / answered 200, not what became of the Home/
  )
})

/** The GLB with bytes added to it as a chunk of a type no reader knows, which readers skip. */
const padded = (glb: Uint8Array, bytes: number): Buffer => {
  const chunk = Buffer.alloc(8 + bytes, 7)
  chunk.writeUInt32LE(bytes, 0)
  chunk.write('PAD ', 4)
  const whole = Buffer.concat([glb, chunk])
  whole.writeUInt32LE(whole.length, 8)
  return whole
}

test('a Home whose models add up to more than 50 MB is saved in a DryFit', async () => {
  const home = testHome()
  const products = await Promise.all(
    (home.products ?? []).map(async (product, i) => {
      const model = `large-${i}.glb`
      const glb = await glbOfBoxes([boxOfSize(product.width, product.height, product.depth)])
      writeFileSync(join(directory, model), padded(glb, 5_000_000))
      return { ...product, model }
    })
  )
  assert.ok(products.length * 5_000_000 > 50_000_000)

  const { status, stderr } = await seed([fileWith({ ...home, products }), '--to', dryfit])

  assert.equal(stderr, '')
  assert.equal(status, 0)
  for (const { name, model } of products)
    assert.ok(
      readFileSync(join(directory, model)).equals((await loadModel(slugOf(home.name), slugOf(name))) ?? Buffer.of())
    )
})
