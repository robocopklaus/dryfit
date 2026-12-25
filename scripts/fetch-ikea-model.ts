/**
 * `pnpm fetch-ikea-model <link-or-number> <directory>`: downloads the 3D model IKEA's product page shows for a Product,
 * the file its 3D viewer loads, into the directory that holds the Home file, and prints a Product entry to paste into
 * that file's `products`, as JSON on stdout.
 *
 * It takes an IKEA product link, such as `https://www.ikea.com/de/de/p/hemnes-sideboard-weiss-gebeizt-80628667/`, or an
 * IKEA number with or without its dots, such as `806.286.67` or `80628667`. From a link it proposes a Name out of its
 * slug, "Hemnes sideboard weiss gebeizt", and saves the model as `hemnes-sideboard-weiss-gebeizt-80628667.glb`; from a
 * number it proposes none, so ask for one, and saves it as `80628667.glb`. It never overwrites a file, and fails
 * instead.
 *
 * The entry's Brand is IKEA, its `width`, `depth` and `height` the model's bounds, rounded to whole millimetres, and
 * its `model` the file's name, relative to the Home file:
 *
 *     {
 *       "name": "Hemnes sideboard weiss gebeizt",
 *       "brand": "IKEA",
 *       "width": 1570,
 *       "depth": 470,
 *       "height": 880,
 *       "model": "hemnes-sideboard-weiss-gebeizt-80628667.glb"
 *     }
 *
 * IKEA has no model for a combination, whose number starts with `s`, or for a Product without a 3D view: it fails then,
 * and the Product goes into the Home file as a box with the sizes its product page states. IKEA's models are its
 * copyright, for planning one's own Home: commit none.
 */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { type Product, slugOf } from '../src/domain/index.ts'
import { measureModel } from '../src/lib/product-models.server.ts'

/** A Product entry for a Home file, whose Name is left out when none is proposed. */
interface ProductEntry extends Omit<Product, 'name'> {
  name?: string
}

/** What an input names: an IKEA number, eight digits, after an `s` for a combination, and the Name proposed for it. */
interface ParsedInput {
  number: string
  name?: string
}

/** An IKEA number, with or without its dots, such as `806.286.67`, or `s` and one for a combination. */
const numberPattern = /^(s?)(\d{3})\.?(\d{3})\.?(\d{2})$/i

/** The number a link's last path segment ends in, after the slug of the Product's name. */
const linkPattern = /\/p\/([^/]+)-(s?\d{8})\/?$/i

/**
 * The number an IKEA product link or number names, and for a link the Name its slug proposes, the slug's words
 * separated by spaces and its first letter in upper case.
 */
const numberAndNameOf = (input: string): ParsedInput => {
  const [, combination, ...digits] = numberPattern.exec(input) ?? []
  if (combination !== undefined) return { number: combination.toLowerCase() + digits.join('') }
  const url = URL.parse(input)
  const isIkea = url !== null && /(^|\.)ikea\.com$/.test(url.hostname)
  const [, slug, number] = (isIkea && linkPattern.exec(url.pathname)) || []
  if (slug === undefined || number === undefined)
    throw new Error(`${input} is neither an IKEA product link nor an IKEA number, such as 806.286.67`)
  const words = slug.replaceAll('-', ' ')
  return { number: number.toLowerCase(), name: words.charAt(0).toUpperCase() + words.slice(1) }
}

/**
 * Downloads the model of the Product the link or number names into the directory with the `fetch` given, and returns
 * its entry.
 */
export const fetchIkeaModel = async (
  input: string,
  directory: string,
  fetch: (url: string) => Promise<Response>
): Promise<ProductEntry> => {
  const { number, name } = numberAndNameOf(input)
  const response = await fetch(`https://web-api.ikea.com/de/de/rotera/static/models/${number}-mini.glb`)
  // IKEA answers 400 for a combination and 404 for another number it has no model for.
  if (!response.ok)
    throw new Error(
      `IKEA has no 3D model for ${number}: enter the Product as a box, with the width, depth and height its product ` +
        'page states'
    )
  const bytes = new Uint8Array(await response.arrayBuffer())
  const { width, height, depth } = await measureModel(bytes)
  const model = `${name === undefined ? '' : `${slugOf(name)}-`}${number}.glb`
  // Fails on an existing file rather than overwrite it.
  await writeFile(join(directory, model), bytes, { flag: 'wx' })
  return {
    ...(name === undefined ? {} : { name }),
    brand: 'IKEA',
    width: Math.round(width),
    depth: Math.round(depth),
    height: Math.round(height),
    model
  }
}

if (import.meta.main) {
  try {
    const { positionals } = parseArgs({ allowPositionals: true })
    const [input, directory] = positionals
    if (input === undefined || directory === undefined || positionals.length > 2)
      throw new Error('Usage: pnpm fetch-ikea-model <link-or-number> <directory>')
    console.log(JSON.stringify(await fetchIkeaModel(input, directory, fetch), undefined, 2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
