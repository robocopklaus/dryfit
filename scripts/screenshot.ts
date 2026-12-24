// Screenshots the pages of a Home in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. It creates a database of its own beside the one `.env` names, migrates it and saves the Home, by
// default the sample Home, to it with that code's own migrations and `scripts/seed.ts`, serves the pages from a dev server of
// its own on a free port, logging to <dir>/vite.log, and drops the database once done, or at the next run if it was
// killed. The dev database, a dev server on port 3000 and other runs at the same time are left alone. `--file <path>`
// takes the Home in that JSON file in place of the sample Home, `--only <part>,<part>` only the pages whose image name
// contains one of the parts, `--narrow` each page a second time on a phone's screen, 390 px wide, as `<name>-narrow.png`,
// and one with details, such as a Room's with a Furnishing, a third time with them open, as `<name>-narrow-details.png`,
// `--locale <locale>` each page in that locale in place of the base locale, as `<name>-<locale>.png` or
// `<name>-<locale>-narrow.png`, and `--dark` each page in the dark colour scheme in place of the light one, as
// `<name>-dark.png`, `<name>-dark-narrow.png` or `<name>-<locale>-dark.png`. Beside the Home's pages it takes the start
// page and the not-found page, and beside each image it saves the page's HTML as the server renders it, as
// `<name>.html` or `<name>-<locale>.html`. `pnpm screenshot <dir> --compare <before-dir>` takes no screenshots: it
// prints which images of two runs are identical, which differ and in which area, which are new in <dir> and which are gone
// from it, counting only `*.png`, and writes each image that differs into <dir>/compared/, before and after side by side.
// `pnpm screenshot <dir> [ref] --serve` takes no screenshots either, nor `--only`, `--narrow`, `--dark` or `--locale`: it
// serves the Home's pages until stopped, printing the server's URL on a line of its own and then the pages', for a hand
// check such as with the driver in `scripts/chrome.ts`.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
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
import { m } from '../src/paraglide/messages.js'
import { baseLocale, locales } from '../src/paraglide/runtime.js'
import { type Browser, openChrome } from './chrome.ts'
import { compareImages, composeImages, groupByArea } from './compare-images.ts'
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
    compare: { type: 'string' },
    serve: { type: 'boolean', default: false }
  }
})
// A browser that opens a served page picks its size, colour scheme and locale.
if (values.serve)
  for (const option of ['only', 'narrow', 'dark', 'locale'] as const)
    if (values[option] !== undefined && values[option] !== false)
      throw new Error(`--serve takes no --${option}: it serves every page, for the browser to pick how to show it.`)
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
  const areas = await groupByArea(resolve(values.compare), resolve(directory), comparison.different)
  for (const [area, names] of areas) console.log(`${names.length} differ in ${area}: ${names.join(', ')}`)
  const compared = join(resolve(directory), 'compared')
  composeImages(resolve(values.compare), resolve(directory), comparison.different, compared)
  console.log(`Each image that differs, before and after side by side: ${compared}`)
  process.exit()
}
// Resolved here, as `scripts/seed.ts` runs in the code's own directory.
const seedArguments = values.file === undefined ? [] : [resolve(values.file)]
const parts = values.only?.split(',')
const output = resolve(directory)
const log = join(output, 'vite.log')
// Everything a run keeps to itself, so runs at the same time stay apart: its files, its port and its database, named
// after its process.
const runDirectory = mkdtempSync(join(tmpdir(), 'dryfit-screenshot-'))
const databasePrefix = 'dryfit_screenshot_'
// Variables set before `.env` is read win over it, in `scripts/seed.ts` as in the dev server.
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
  width: number
  height: number
  /** Whether a page's details stay closed until a click opens them. */
  hasClosedDetails: boolean
}

const screens: Screen[] = [
  { suffix: '', width: 1280, height: 800, hasClosedDetails: false },
  // A phone's.
  ...(values.narrow ? [{ suffix: '-narrow', width: 390, height: 844, hasClosedDetails: true }] : [])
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

/** Screenshots each page from the dev server on the port, on each screen in a Chrome of its own. */
const screenshotPages = async (pages: Page[], port: number): Promise<void> => {
  const browsers = new Map<Screen, Browser>()
  const toggle = m.toggleDetails({}, { locale: locale ?? baseLocale })
  try {
    for (const screen of screens) browsers.set(screen, await openChrome({ ...screen, isDark: values.dark, locale }))
    for (const page of pages) {
      const url = `http://localhost:${port}${page.path}`
      // The first answer also warms the server up.
      const { status, html } = await renderOnceUp(url, page.status)
      if (status !== page.status) throw new Error(`${url} answers ${status}: see ${log}`)
      const name = `${slugOf(page.name)}${localeSuffix}`
      writeFileSync(join(output, `${name}.html`), html)
      for (const [{ suffix, hasClosedDetails }, browser] of browsers) {
        const file = join(output, `${name}${colourSchemeSuffix}${suffix}.png`)
        const detailsFile = file.replace(/\.png$/, '-details.png')
        // An image from an earlier run must not stand in for one this run fails to take.
        for (const old of [file, detailsFile]) rmSync(old, { force: true })
        await browser.open(url)
        await browser.screenshot(file)
        console.log(file)
        const hasToggle = `[...document.querySelectorAll('button')].some(({ textContent }) => textContent === ${JSON.stringify(toggle)})`
        if (!hasClosedDetails || !(await browser.evaluate(hasToggle))) continue
        await browser.click(toggle)
        await browser.screenshot(detailsFile)
        console.log(detailsFile)
      }
    }
  } finally {
    for (const browser of browsers.values()) await browser.close()
  }
}

/**
 * Prints the URL of the start page and of each of the Home's pages once the dev server on the port answers, and waits
 * until the run is stopped.
 */
const serveUntilStopped = async (pages: Page[], port: number): Promise<void> => {
  // Listening for the signal keeps the run alive to drop its database.
  const stopped = new Promise(stop => {
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  })
  const url = `http://localhost:${port}`
  const { status } = await renderOnceUp(url, 200)
  if (status !== 200) throw new Error(`${url} answers ${status}: see ${log}`)
  console.log(
    [
      url,
      ...pages.map(({ path, name }) => `${url}${path} ${name}`),
      `Stop it with \`kill ${process.pid}\`, which drops its database.`
    ].join('\n')
  )
  await stopped
}

/** Serves the app from the directory while the run uses the port it serves on, and stops the server then. */
const serve = async (root: string, whileServing: (port: number) => Promise<void>): Promise<void> => {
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
    await whileServing(port)
  } finally {
    server.kill()
    await exited.catch(() => undefined)
  }
}

/**
 * Migrates the database and saves the Home to it with the code in the directory, then screenshots its pages asked for, or
 * serves them with `--serve`.
 */
const screenshotOrServe = async (root: string): Promise<void> => {
  const db = drizzle({ connection: { url: env.DATABASE_URL, onnotice: () => {} } })
  try {
    await migrate(db, { migrationsFolder: join(root, 'drizzle') })
  } finally {
    await db.$client.end()
  }
  // What `pnpm seed` runs, without its `docker compose up`: the run reached Postgres already, which may be no container
  // of the project's own, such as CI's. It prints the path and name of each page, one `<path> <name>` per line.
  const seedOutput = execFileSync(
    process.execPath,
    ['--env-file-if-exists=.env', 'scripts/seed.ts', ...seedArguments],
    { cwd: root, env, encoding: 'utf8' }
  )
  const homePages = seedOutput
    .trim()
    .split('\n')
    .map((line): Page => {
      const [, path, name] = /^(\/\S*) (.+)$/.exec(line) ?? []
      if (path === undefined || name === undefined) throw new Error(`\`scripts/seed.ts\` printed no page: ${line}`)
      return { name, path, status: 200 }
    })
  if (values.serve) {
    await serve(root, port => serveUntilStopped(homePages, port))
    return
  }
  // The run's database holds only the Home, so the start page lists it alone.
  const pages = [
    { name: 'Homes', path: '/', status: 200 },
    ...homePages,
    { name: 'Page not found', path: '/homes/no-such-home', status: 404 }
  ].filter(({ name }) => parts === undefined || parts.some(part => slugOf(name).includes(part)))
  if (pages.length === 0) throw new Error(`No page's image name contains any of ${values.only}.`)
  await serve(root, port => screenshotPages(pages, port))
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
      await screenshotOrServe(worktree)
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', worktree])
    }
  } else await screenshotOrServe('.')
} finally {
  await dropDatabase(env.DATABASE_URL)
  rmSync(runDirectory, { recursive: true, force: true })
}
