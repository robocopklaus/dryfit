/** What `pnpm screenshot` is asked for, as the comment at the top of `screenshot.ts` lists it. */
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { type Locale, locales } from '../src/paraglide/runtime.js'
import { type Clip, clipSchema } from './clip.ts'

interface ScreenshotOptions {
  directory: string
  ref: string | undefined
  file: string | undefined
  /** The file of each Home saved beside the one shown. */
  beside: string[]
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
      beside: { type: 'string', multiple: true },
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
  const takesNo = (option: string, others: (keyof typeof values)[], reason: string): void => {
    for (const other of others)
      if (values[other] !== undefined && values[other] !== false)
        throw new Error(`--${option} takes no --${other}: ${reason}.`)
  }
  const howToShow = ['clip', 'narrow', 'dark', 'locale'] as const
  if (values.serve)
    takesNo('serve', ['only', 'path', ...howToShow], 'it serves every page, for the browser to pick how to show it')
  if (values.compare !== undefined)
    takesNo('compare', ['beside', 'path', ...howToShow], 'it compares the images two runs saved, or those --only names')
  if (values.path !== undefined) takesNo('path', ['only'], 'it names the one page to take')
  const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(positionals)
  return {
    directory,
    ref,
    file: values.file,
    beside: values.beside ?? [],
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
