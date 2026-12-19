// Screenshots the pages of a Home in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. It creates a database of its own beside the one `.env` names, migrates it and saves the Home, by
// default the sample Home, to it with that code's own migrations and `pnpm seed`, serves the pages from a dev server of
// its own on a free port, logging to <dir>/vite.log, and drops the database once done, or at the next run if it was
// killed. The dev database, a dev server on port 3000 and other runs at the same time are left alone. `--file <path>`
// takes the Home in that JSON file in place of the sample Home, `--only <part>,<part>` only the pages whose image name
// contains one of the parts, `--narrow` each page a second time on a narrow screen, as `<name>-narrow.png`,
// `--locale <locale>` each page in that locale in place of the base locale, as `<name>-<locale>.png` or
// `<name>-<locale>-narrow.png`, and `--dark` each page in the dark colour scheme in place of the light one, as
// `<name>-dark.png`, `<name>-dark-narrow.png` or `<name>-<locale>-dark.png`. Beside the Home's pages it takes the start
// page and the not-found page, and beside each image it saves the page's HTML as the server renders it, as
// `<name>.html` or `<name>-<locale>.html`. `pnpm screenshot <dir> --compare <before-dir>` takes no screenshots: it
// prints which images of two runs are identical, which differ, which are new in <dir> and which are gone from it,
// counting only `*.png`, and writes each image that differs into <dir>/compared/, before and after side by side.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { z } from 'zod'
import { slugOf } from '../src/domain/index.ts'
import { databaseUrl } from '../src/lib/db.server.ts'
import { baseLocale, locales } from '../src/paraglide/runtime.js'
import { chrome, compareImages, composeImages } from './compare-images.ts'
import { databaseNames, dropDatabase, recreateDatabase } from './database-server.ts'

/** A port no server listens on now, as the system picks one. */
const freePort = async (): Promise<number> => {
  const server = createServer().listen(0)
  await once(server, 'listening')
  const { port } = z.object({ port: z.int() }).parse(server.address())
  server.close()
  return port
}

/** Whether a process with the id runs. */
const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
  } catch (error) {
    return !(error instanceof Error && 'code' in error && error.code === 'ESRCH')
  }
  return true
}

/** The URL of the database with the name, on the server `.env` names. */
const databaseUrlNamed = (name: string): string => {
  const url = new URL(databaseUrl)
  url.pathname = `/${name}`
  return url.href
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string' },
    only: { type: 'string' },
    narrow: { type: 'boolean', default: false },
    dark: { type: 'boolean', default: false },
    locale: { type: 'string' },
    compare: { type: 'string' }
  }
})
const locale = z.enum(locales).optional().parse(values.locale)
/** Follows the page's name in its image's name, before the screen's suffix. */
const localeSuffix = locale === undefined ? '' : `-${locale}`
/** Follows the locale's suffix in a dark image's name. */
const colourSchemeSuffix = values.dark ? '-dark' : ''
const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(positionals)
if (values.compare !== undefined) {
  const comparison = compareImages(resolve(values.compare), resolve(directory))
  console.log(
    Object.entries(comparison)
      .flatMap(([group, names]: [string, string[]]) => [`${names.length} ${group}`, ...names.map(name => `  ${name}`)])
      .join('\n')
  )
  const compared = join(resolve(directory), 'compared')
  composeImages(resolve(values.compare), resolve(directory), comparison.different, compared)
  console.log(`Each image that differs, before and after side by side: ${compared}`)
  process.exit()
}
// Resolved here, as `pnpm seed` runs in the code's own directory.
const seedArguments = values.file === undefined ? [] : [resolve(values.file)]
const parts = values.only?.split(',')
/** #121, the first commit whose `pnpm seed` prints every page of the sample Home. */
const firstFullSeed = 'a34e418'
if (ref && spawnSync('git', ['merge-base', '--is-ancestor', firstFullSeed, ref]).status === 1)
  throw new Error(`${ref} predates #121: screenshot it with its own script, from a worktree of it.`)
const output = resolve(directory)
const log = join(output, 'vite.log')
// Everything a run keeps to itself, so runs at the same time stay apart: its files, its port and its database, named
// after its process.
const runDirectory = mkdtempSync(join(tmpdir(), 'dryfit-screenshot-'))
const databasePrefix = 'dryfit_screenshot_'
// Variables set before `.env` is read win over it, in `pnpm seed` as in the dev server.
// oxlint-disable-next-line node/no-process-env -- the children need the whole environment
const env = { ...process.env, DATABASE_URL: databaseUrlNamed(`${databasePrefix}${process.pid}`) }

interface Page {
  name: string
  path: string
  /** The status the server answers the page with. */
  status: number
}

interface RenderedPage {
  status: number
  html: string
}

interface Screen {
  /** Follows the page's name in its image's name. */
  suffix: string
  size: string
}

// Headless Chrome lays a page out at least 500 px wide and only crops the image to a narrower window, so the narrow
// screen is as narrow as a page gets laid out: a phone's 390 px would show a layout 500 px wide. Neither framing a page
// in a narrower iframe (its 3D view stays blank below about 400 px) nor emulating a narrower viewport over the DevTools
// protocol (the scene misses the virtual time budget, so images come out blank and differ between runs) gives a
// narrower screen that renders reliably.
const screens: Screen[] = [
  { suffix: '', size: '1280,800' },
  ...(values.narrow ? [{ suffix: '-narrow', size: '500,844' }] : [])
]

/**
 * The page at the URL as the server renders it in the run's locale, once it answers with the status, after at most a
 * minute, as the dev server starts up.
 */
const renderOnceUp = async (url: string, status: number): Promise<RenderedPage> => {
  let rendered: RenderedPage = { status: 0, html: '' }
  for (let attempt = 0; attempt < 60 && rendered.status !== status; attempt++) {
    rendered = await fetch(url, { headers: { 'Accept-Language': locale ?? baseLocale } }).then(
      async response => ({ status: response.status, html: await response.text() }),
      () => ({ status: 0, html: '' })
    )
    if (rendered.status !== status) await sleep(1000)
  }
  return rendered
}

/**
 * Whether the page Chrome dumped holds a 3D view that has not drawn: its canvas has no `width` until the renderer is
 * created, which waits for a frame to report the size the canvas fills. Virtual time runs on without a frame, so a busy
 * machine, such as one running several screenshot runs at once, can spend the whole budget before the first (#225).
 * Every blank 3D view seen so far had no `width`; one that has a `width` but drew nothing would pass.
 */
const hasUndrawnCanvas = (dom: string): boolean => /<canvas(?![^>]*\swidth=)/.test(dom)

/**
 * Screenshots the page at the URL on a screen of the size into the file, a second time if Chrome ends on a signal or the
 * page's 3D view has not drawn, and throws if it still saves no image, with what Chrome wrote to stderr, or one whose 3D
 * view has not drawn. Chrome can abort at launch, before it loads the page, when macOS refuses its own copy of itself
 * (#168).
 */
const screenshotPage = (url: string, size: string, file: string): void => {
  // Chrome can end without an image and without an error, so an image from an earlier run must not stand in for one.
  rmSync(file, { force: true })
  // Headless Chrome draws WebGL only through SwiftShader; the virtual time budget lets the scene render first.
  const run = () =>
    spawnSync(
      chrome,
      [
        '--headless=new',
        `--user-data-dir=${join(runDirectory, 'chrome')}`,
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--hide-scrollbars',
        // Chrome follows the machine's colour scheme unless told otherwise: 0 is dark, 1 light.
        `--blink-settings=preferredColorScheme=${values.dark ? 0 : 1}`,
        // The app picks the locale the browser prefers, as it sets no cookie of its own, so the base locale is asked for
        // too, whatever language the machine prefers.
        `--accept-lang=${locale ?? baseLocale}`,
        `--window-size=${size}`,
        '--virtual-time-budget=20000',
        '--dump-dom',
        `--screenshot=${file}`,
        url
      ],
      // The DOM of a large Home's page may outgrow the default buffer of 1 MiB, which would kill Chrome.
      { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: Infinity }
    )
  let result = run()
  if (result.signal !== null) {
    console.warn(`Chrome ended on ${result.signal} on ${url} at ${size}, trying again:\n${result.stderr}`)
    result = run()
  } else if (hasUndrawnCanvas(result.stdout)) {
    console.warn(`The 3D view of ${url} at ${size} had not drawn, trying again.`)
    result = run()
  }
  if (result.error) throw result.error
  if (result.status !== 0 || !existsSync(file))
    throw new Error(
      `Chrome saved no image of ${url} at ${size}, ending on ${result.signal ?? `status ${result.status}`}:\n${result.stderr}`
    )
  if (hasUndrawnCanvas(result.stdout))
    throw new Error(`The 3D view of ${url} at ${size} had not drawn, twice: ${file} shows a blank canvas.`)
}

/** Screenshots each page from the dev server on the port, on each screen. */
const screenshotPages = async (pages: Page[], port: number): Promise<void> => {
  for (const page of pages) {
    const url = `http://localhost:${port}${page.path}`
    // The first answer also warms the server up.
    const { status, html } = await renderOnceUp(url, page.status)
    if (status !== page.status) throw new Error(`${url} answers ${status}: see ${log}`)
    writeFileSync(join(output, `${slugOf(page.name)}${localeSuffix}.html`), html)
    for (const { suffix, size } of screens) {
      const file = join(output, `${slugOf(page.name)}${localeSuffix}${colourSchemeSuffix}${suffix}.png`)
      screenshotPage(url, size, file)
      console.log(file)
    }
  }
}

/** Serves the app from the directory while the pages are screenshot, and stops the server once it is done. */
const serveAndScreenshot = async (root: string, pages: Page[]): Promise<void> => {
  // Picked just before the server takes it, so no other run can take it in between.
  const port = await freePort()
  const logFile = openSync(log, 'w')
  const server = spawn(
    join(root, 'node_modules/.bin/vite'),
    ['dev', '--port', String(port), '--strictPort', '--bypass-lock'],
    {
      cwd: root,
      env,
      stdio: ['ignore', logFile, logFile]
    }
  )
  // Listening at once turns a failed start into a rejection instead of a crash.
  const exited = once(server, 'exit')
  try {
    await screenshotPages(pages, port)
  } finally {
    server.kill()
    await exited.catch(() => undefined)
  }
}

/** Migrates the database and saves the Home to it with the code in the directory, then screenshots its pages asked for. */
const screenshotCode = async (root: string): Promise<void> => {
  const db = drizzle({ connection: { url: env.DATABASE_URL, onnotice: () => {} } })
  try {
    await migrate(db, { migrationsFolder: join(root, 'drizzle') })
  } finally {
    await db.$client.end()
  }
  // `pnpm seed` prints the path and name of each page, one `<path> <name>` per line.
  const seedOutput = execFileSync('pnpm', ['--silent', 'seed', ...seedArguments], { cwd: root, env, encoding: 'utf8' })
  const homePages = seedOutput
    .trim()
    .split('\n')
    .map((line): Page => {
      const [, path, name] = /^(\/\S*) (.+)$/.exec(line) ?? []
      if (path === undefined || name === undefined) throw new Error(`\`pnpm seed\` printed no page: ${line}`)
      return { name, path, status: 200 }
    })
  // The run's database holds only the Home, so the start page lists it alone.
  const pages = [
    { name: 'Homes', path: '/', status: 200 },
    ...homePages,
    { name: 'Page not found', path: '/homes/no-such-home', status: 404 }
  ].filter(({ name }) => parts === undefined || parts.some(part => slugOf(name).includes(part)))
  if (pages.length === 0) throw new Error(`No page's image name contains any of ${values.only}.`)
  await serveAndScreenshot(root, pages)
}

mkdirSync(output, { recursive: true })
// A run that was killed could not drop its database: drop those of runs that are gone.
for (const name of await databaseNames(databaseUrl, databasePrefix))
  if (!isRunning(Number(name.slice(databasePrefix.length)))) await dropDatabase(databaseUrlNamed(name))
await recreateDatabase(env.DATABASE_URL)
try {
  if (ref) {
    const worktree = join(runDirectory, 'worktree')
    execFileSync('git', ['worktree', 'add', '--detach', worktree, ref])
    try {
      // Installed, not linked: pnpm relinks a linked node_modules to the worktree, which breaks it once the worktree is gone.
      execFileSync('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: worktree })
      await screenshotCode(worktree)
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', worktree])
    }
  } else await screenshotCode('.')
} finally {
  await dropDatabase(env.DATABASE_URL)
  rmSync(runDirectory, { recursive: true, force: true })
}
