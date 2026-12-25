import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { productSchema } from '../src/domain/index.ts'
import { readModels } from '../src/lib/product-models.server.ts'
import { fetchIkeaModel } from './fetch-ikea-model.ts'
import { boxOfSize, dracoWebpGlbOfBoxes } from './glb-of-boxes.ts'
import { newDirectory } from './new-directory.ts'

/** A model as IKEA's 3D viewer loads one: compressed with Draco and textured with WebP, 800 × 870 × 450 mm. */
const model = new Uint8Array(await dracoWebpGlbOfBoxes([boxOfSize(800, 870, 450)]))

/** The URLs a replaced `fetch` was asked for, and that `fetch`, which answers each with the response. */
interface FakeFetch {
  urls: string[]
  fetch: (url: string) => Promise<Response>
}

const fakeFetch = (response: () => Response = () => new Response(model)): FakeFetch => {
  const urls: string[] = []
  return {
    urls,
    fetch: url => {
      urls.push(url)
      return Promise.resolve(response())
    }
  }
}

test('a plain number fetches the model IKEA’s 3D viewer loads and saves it as the number, proposing the Brand IKEA and no Name', async () => {
  const directory = newDirectory()
  const { urls, fetch } = fakeFetch()

  const entry = await fetchIkeaModel('80628667', directory, fetch)

  assert.deepEqual(urls, ['https://web-api.ikea.com/de/de/rotera/static/models/80628667-mini.glb'])
  assert.deepEqual(entry, { brand: 'IKEA', width: 800, depth: 450, height: 870, model: '80628667.glb' })
  assert.deepEqual(readFileSync(join(directory, '80628667.glb')), Buffer.from(model))
})

test('a dotted number fetches and saves the model as the plain number', async () => {
  const { urls, fetch } = fakeFetch()

  const entry = await fetchIkeaModel('806.286.67', newDirectory(), fetch)

  assert.deepEqual(urls, ['https://web-api.ikea.com/de/de/rotera/static/models/80628667-mini.glb'])
  assert.equal(entry.model, '80628667.glb')
})

test('a link proposes a Name out of its slug and saves the model under the Name’s slug and the link’s number', async () => {
  const directory = newDirectory()
  const { urls, fetch } = fakeFetch()

  const entry = await fetchIkeaModel(
    'https://www.ikea.com/de/de/p/hemnes-sideboard-weiss-gebeizt-80628667/?selectedVariant=1',
    directory,
    fetch
  )

  assert.deepEqual(urls, ['https://web-api.ikea.com/de/de/rotera/static/models/80628667-mini.glb'])
  assert.deepEqual(entry, {
    name: 'Hemnes sideboard weiss gebeizt',
    brand: 'IKEA',
    width: 800,
    depth: 450,
    height: 870,
    model: 'hemnes-sideboard-weiss-gebeizt-80628667.glb'
  })
  assert.deepEqual(readFileSync(join(directory, entry.model ?? '')), Buffer.from(model))
})

test('the entry from a link is a Product whose model, in the Home file’s directory, measures it', async () => {
  const directory = newDirectory()

  const entry = await fetchIkeaModel(
    'https://www.ikea.com/de/de/p/hemnes-sideboard-weiss-gebeizt-80628667/',
    directory,
    fakeFetch().fetch
  )

  const product = productSchema.parse(entry)
  const { models, issues } = await readModels([product], path => readFile(join(directory, path)))
  assert.deepEqual(issues, [])
  assert.deepEqual(models, [readFileSync(join(directory, 'hemnes-sideboard-weiss-gebeizt-80628667.glb'))])
})

test('an input that is neither an IKEA product link nor a number is rejected, fetching nothing', async () => {
  const { urls, fetch } = fakeFetch()

  for (const input of ['8062866', '806-286-67', 'hemnes', 'https://example.com/de/de/p/hemnes-80628667/'])
    await assert.rejects(fetchIkeaModel(input, newDirectory(), fetch), {
      message: `${input} is neither an IKEA product link nor an IKEA number, such as 806.286.67`
    })
  assert.deepEqual(urls, [])
})

test('a combination, which IKEA answers with 400, and a number it answers with 404 fail, saying to enter the Product as a box, and save nothing', async () => {
  for (const [number, status] of [
    ['s19384756', 400],
    ['00000000', 404]
  ] as const) {
    const directory = newDirectory()
    const { fetch } = fakeFetch(() => new Response(null, { status }))

    await assert.rejects(fetchIkeaModel(number, directory, fetch), {
      message:
        `IKEA has no 3D model for ${number}: enter the Product as a box, with the width, depth and height its product ` +
        'page states'
    })
    assert.deepEqual(readdirSync(directory), [])
  }
})

test('a file that already exists under the model’s name fails, and is left unchanged', async () => {
  const directory = newDirectory()
  const file = join(directory, '80628667.glb')
  writeFileSync(file, 'an earlier model')

  await assert.rejects(fetchIkeaModel('80628667', directory, fakeFetch().fetch), {
    message: `EEXIST: file already exists, open '${file}'`
  })
  assert.equal(readFileSync(file, 'utf8'), 'an earlier model')
})

const fetchIkeaModelCommand = (...args: string[]) =>
  spawnSync(process.execPath, ['scripts/fetch-ikea-model.ts', ...args], { encoding: 'utf8' })

test('the command reports an unknown flag on one line, and fails', () => {
  const { status, stdout, stderr } = fetchIkeaModelCommand('--help')

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /^Unknown option '--help'.*\n$/)
})

test('the command reports its usage when the directory is missing, and fails', () => {
  const { status, stdout, stderr } = fetchIkeaModelCommand('80628667')

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.equal(stderr, 'Usage: pnpm fetch-ikea-model <link-or-number> <directory>\n')
})

test('the command reports an input that is neither a link nor a number, and fails, saving nothing', () => {
  const directory = newDirectory()

  const { status, stdout, stderr } = fetchIkeaModelCommand('hemnes', directory)

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.equal(stderr, 'hemnes is neither an IKEA product link nor an IKEA number, such as 806.286.67\n')
  assert.deepEqual(readdirSync(directory), [])
})
