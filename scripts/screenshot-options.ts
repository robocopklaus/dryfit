/**
 * What `pnpm screenshot <dir> [ref]` is asked for: what each option does stands beside it in `readOptions`. There,
 * `<name>` is what a page's image is named after, as the comment at the top of `screenshot.ts` says, and `<image>` that
 * with the suffixes of the locale, the colour scheme and the screen.
 */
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
      /** Takes the Home in this JSON file in place of the sample Home. */
      file: { type: 'string' },
      /**
       * Saves the Home in this JSON file beside the one shown, which replaces one of its Name, so the start page lists
       * several Homes in place of leading to the only one, and a run takes it too, but no page of the Home beside. Given
       * once or several times.
       */
      beside: { type: 'string', multiple: true },
      /**
       * `<part>,<part>`: takes only the pages whose image name, without the suffixes below, contains one of the parts.
       * Limits `--compare` to the images whose whole name contains one, a suffix such as `-narrow` included. A run that
       * lists `homes`, the start page, needs `--beside`.
       */
      only: { type: 'string' },
      /**
       * Takes the page at this path alone, for a state that has no page of its own, such as another Piece picked than a
       * Furnishing's last. `/`, the start page, needs `--beside`.
       */
      path: { type: 'string' },
      /**
       * `<x>,<y>,<width>,<height>`: takes that part of each page, its details closed on a phone's screen, a second
       * time, four times as large, as `<image>-clip.png`.
       */
      clip: { type: 'string' },
      /**
       * Takes each page a second time on a phone's screen, 390 px wide, as `<name>-narrow.png`, and one with details,
       * such as a Room's, a third time with them open, as `<name>-narrow-details.png`.
       */
      narrow: { type: 'boolean', default: false },
      /**
       * Takes each page in the dark colour scheme in place of the light one, as `<name>-dark.png`,
       * `<name>-dark-narrow.png` or `<name>-<locale>-dark.png`.
       */
      dark: { type: 'boolean', default: false },
      /**
       * Takes each page in this locale in place of the base locale, as `<name>-<locale>.png` or
       * `<name>-<locale>-narrow.png`.
       */
      locale: { type: 'string' },
      /**
       * `pnpm screenshot <dir> --compare <before-dir>`: compares the images in <dir> with those a run before saved in
       * <before-dir>. Prints how many are identical, which differ and in which area, which are new in <dir> and which
       * are gone from it, counting only `*.png`, and which labels each Plan lost and gained. Writes each image that
       * differs into <dir>/compared/, before and after side by side, and sheets of those that differ or are new, scaled
       * down, into <dir>/sheets/, and prints how many sheets there are and which of these images show a Plan.
       */
      compare: { type: 'string' },
      /**
       * Serves the Home's pages until stopped, printing the server's URL on a line of its own and then the pages', for
       * a hand check such as with the driver in `scripts/chrome.ts`.
       */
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
  const parts = values.only?.split(',')
  if (values.compare === undefined && !values.beside && (values.path === '/' || parts?.includes('homes')))
    throw new Error(
      'The start page needs --beside with a Home of another Name: with one Home saved it leads to that one.'
    )
  const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(positionals)
  return {
    directory,
    ref,
    file: values.file,
    beside: values.beside ?? [],
    parts,
    path: z.string().startsWith('/').optional().parse(values.path),
    clip: clipSchema.optional().parse(values.clip),
    isNarrow: values.narrow,
    isDark: values.dark,
    locale: z.enum(locales).optional().parse(values.locale),
    compare: values.compare,
    shouldServe: values.serve
  }
}
