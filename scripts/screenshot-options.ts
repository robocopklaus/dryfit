/** What `pnpm screenshot` is asked for, as the comment at the top of `screenshot.ts` lists it. */
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { type Locale, locales } from '../src/paraglide/runtime.js'
import { type Clip, clipSchema } from './clip.ts'

interface ScreenshotOptions {
  directory: string
  ref: string | undefined
  file: string | undefined
  /** The parts `--only` lists. */
  parts: string[] | undefined
  path: string | undefined
  clip: Clip | undefined
  isNarrow: boolean
  isDark: boolean
  locale: Locale | undefined
  compare: string | undefined
  shouldServe: boolean
}

/** Reads the command line, and throws where two options contradict each other. */
export const readOptions = (): ScreenshotOptions => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      file: { type: 'string' },
      only: { type: 'string' },
      path: { type: 'string' },
      clip: { type: 'string' },
      narrow: { type: 'boolean', default: false },
      dark: { type: 'boolean', default: false },
      locale: { type: 'string' },
      compare: { type: 'string' },
      serve: { type: 'boolean', default: false }
    }
  })
  // A browser that opens a served page picks its size, colour scheme and locale.
  if (values.serve)
    for (const option of ['only', 'path', 'clip', 'narrow', 'dark', 'locale'] as const)
      if (values[option] !== undefined && values[option] !== false)
        throw new Error(`--serve takes no --${option}: it serves every page, for the browser to pick how to show it.`)
  if (values.path !== undefined && values.only !== undefined)
    throw new Error('--path names the one page to take, so it takes no --only.')
  const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(positionals)
  return {
    directory,
    ref,
    file: values.file,
    parts: values.only?.split(','),
    path: z.string().startsWith('/').optional().parse(values.path),
    clip: clipSchema.optional().parse(values.clip),
    isNarrow: values.narrow,
    isDark: values.dark,
    locale: z.enum(locales).optional().parse(values.locale),
    compare: values.compare,
    shouldServe: values.serve
  }
}
