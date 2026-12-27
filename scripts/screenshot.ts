// Screenshots the pages of a Home in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. An image is named after what its page shows, such as `kitchen.png`, or after its page's path where
// another page would take the same name, such as `homes-sample-home-storeys-cellar-rooms-kitchen.png` and
// `homes-sample-home-storeys-ground-floor-rooms-kitchen.png` for two Kitchens. It creates a database of its own beside
// the one `.env` names, migrates it and saves the Home, by default the sample Home, to it with that code's own
// migrations and `scripts/seed.ts`, serves the pages from a dev server of its own on a free port, logging to
// <dir>/vite.log, and drops the database once done, or at the next run if it was killed. The dev database, a dev server
// on port 3000 and other runs at the same time are left alone. `--file <path>` takes the Home in that JSON file in
// place of the sample Home, `--beside <path>`, given once or several times, saves the Home in that JSON file beside the
// one shown, which replaces one of its Name, for a start page that lists several Homes, and adds no images, `--only
// <part>,<part>` only the pages whose image name contains one of the parts, `--path <path>` the page at that path
// alone, for a state that has no page of its own, such as another Piece picked than a Furnishing's last, `--clip
// <x>,<y>,<width>,<height>` that part of each page, its details closed on a phone's screen, a second time, four times
// as large, as `<image>-clip.png`, `--narrow` each page a second time on a phone's screen, 390 px wide, as
// `<name>-narrow.png`, and one with details, such as a Room's with a Furnishing, a third time with them open, as
// `<name>-narrow-details.png`, `--locale <locale>` each page in that locale in place of the base locale, as
// `<name>-<locale>.png` or `<name>-<locale>-narrow.png`, and `--dark` each page in the dark colour scheme in place of
// the light one, as `<name>-dark.png`, `<name>-dark-narrow.png` or `<name>-<locale>-dark.png`. Without `--path` it
// takes the start page and the not-found page too. Beside each image it saves the page's HTML as the server renders it,
// as `<name>.html` or `<name>-<locale>.html`, and beside a Plan's the labels it shows, as `<image>.labels.json`. `pnpm
// screenshot <dir> --compare <before-dir>` takes no screenshots: it prints how many images of two runs are identical,
// which differ and in which area, which are new in <dir> and which are gone from it, counting only `*.png`, and which
// labels each Plan lost and gained, and writes each image that differs into <dir>/compared/, before and after side by
// side, and sheets of those that differ or are new, scaled down, into <dir>/sheets/. `--only` limits all of it to the
// images whose whole name contains one of the parts, a suffix such as `-narrow` included, where a run looks for them in
// the name without its suffixes. `pnpm screenshot <dir> [ref] --serve` takes no screenshots either, nor an option that
// picks pages or how to show them: it serves the Home's pages until stopped, printing the server's URL on a line of its
// own and then the pages', for a hand check such as with the driver in `scripts/chrome.ts`.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { z } from 'zod'
import { databaseUrl } from '../src/lib/db.server.ts'
import { m } from '../src/paraglide/messages.js'
import { baseLocale } from '../src/paraglide/runtime.js'
import { type Browser, openChrome } from './chrome.ts'
import { printComparison } from './compare-images.ts'
import { databaseNames, dropDatabase, recreateDatabase } from './database-server.ts'
import type { Page } from './home-pages.ts'
import { labelsFileOf, savePlanLabels } from './plan-labels.ts'
import { readOptions } from './screenshot-options.ts'
import { imageNameOfPath, pagesToScreenshot, type ScreenshotPage } from './screenshot-pages.ts'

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

const options = readOptions()
const { directory, ref, parts, locale } = options
/** Follows `imageName` in the name of a page's image, before the screen's suffix. */
const localeSuffix = locale === undefined ? '' : `-${locale}`
/** Follows the locale's suffix in a dark image's name. */
const colourSchemeSuffix = options.isDark ? '-dark' : ''
if (options.compare !== undefined) {
  await printComparison(resolve(options.compare), resolve(directory), parts)
  process.exit()
}
// Resolved here, as `scripts/seed.ts` runs in the code's own directory.
const seedArguments = options.file === undefined ? [] : [resolve(options.file)]
const filesBeside = options.beside.map(file => resolve(file))
const output = resolve(directory)
const log = join(output, 'vite.log')
// Everything a run keeps to itself, so runs at the same time stay apart: its files, its port and its database, named
// after its process.
const runDirectory = mkdtempSync(join(tmpdir(), 'dryfit-screenshot-'))
const databasePrefix = 'dryfit_screenshot_'
// Variables set before `.env` is read win over it, in `scripts/seed.ts` as in the dev server.
// oxlint-disable-next-line node/no-process-env -- the children need the whole environment
const env = { ...process.env, DATABASE_URL: databaseUrlNamed(`${databasePrefix}${process.pid}`) }

interface RenderedPage {
  status: number
  html: string
  /** Where the page's URL leads, after any redirect. */
  url: string
}

interface Screen {
  /** Follows `imageName`, and the suffixes above, in the name of a page's image. */
  suffix: string
  width: number
  height: number
  /** Whether a page's details stay closed until a click opens them. */
  hasClosedDetails: boolean
}

const screens: Screen[] = [
  { suffix: '', width: 1280, height: 800, hasClosedDetails: false },
  // A phone's.
  ...(options.isNarrow ? [{ suffix: '-narrow', width: 390, height: 844, hasClosedDetails: true }] : [])
]

for (const { suffix, width, height } of screens)
  if (options.clip && (options.clip.x + options.clip.width > width || options.clip.y + options.clip.height > height))
    throw new Error(`--clip reaches past the ${width} × ${height} px of the ${suffix ? 'narrow' : 'wide'} screen.`)

/**
 * The page at the URL as the server renders it in the run's locale, once it answers with the status, after at most a
 * minute, as the dev server starts up, or that there is none.
 */
const renderOnceUp = async (url: string, status: number): Promise<RenderedPage> => {
  let rendered: RenderedPage = { status: 0, html: '', url }
  for (let attempt = 0; attempt < 60 && ![status, 404].includes(rendered.status); attempt++) {
    rendered = await fetch(url, { headers: { 'Accept-Language': locale ?? baseLocale } }).then(
      async response => ({ status: response.status, html: await response.text(), url: response.url }),
      () => ({ status: 0, html: '', url })
    )
    if (![status, 404].includes(rendered.status)) await sleep(1000)
  }
  return rendered
}

/** Screenshots each page from the dev server on the port, on each screen in a Chrome of its own. */
const screenshotPages = async (pages: ScreenshotPage[], port: number): Promise<void> => {
  const browsers = new Map<Screen, Browser>()
  const toggle = m.toggleDetails({}, { locale: locale ?? baseLocale })
  try {
    for (const screen of screens) browsers.set(screen, await openChrome({ ...screen, isDark: options.isDark, locale }))
    for (const page of pages) {
      const url = `http://localhost:${port}${page.path}`
      // The first answer also warms the server up.
      const { status, html, url: shown } = await renderOnceUp(url, page.status)
      if (status !== page.status) throw new Error(`${url} answers ${status}: see ${log}`)
      // The route drops a search param that names nothing, such as a Piece the Furnishing lacks.
      if (options.path !== undefined && shown !== url) throw new Error(`${url} leads to ${shown}`)
      const name = `${page.imageName}${localeSuffix}`
      writeFileSync(join(output, `${name}.html`), html)
      for (const [{ suffix, hasClosedDetails }, browser] of browsers) {
        const image = join(output, `${name}${colourSchemeSuffix}${suffix}`)
        const [file, clipFile, detailsFile] = [`${image}.png`, `${image}-clip.png`, `${image}-details.png`]
        // What an earlier run saved must not stand in for what this run fails to.
        for (const old of [file, clipFile, labelsFileOf(image), ...(hasClosedDetails ? [detailsFile] : [])])
          rmSync(old, { force: true })
        await browser.open(url)
        await browser.screenshot(file)
        await savePlanLabels(browser, image)
        console.log(file)
        if (options.clip) {
          await browser.screenshot(clipFile, options.clip)
          console.log(clipFile)
        }
        if (!hasClosedDetails || !(await browser.hasControl(toggle))) continue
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
 * Saves a Home with the code in the directory and returns the path and name of each of its pages, one `<path> <name>` per
 * line. It runs what `pnpm seed` runs, without its `docker compose up`: the run reached Postgres already, which may be no
 * container of the project's own, such as CI's.
 */
const seed = (root: string, args: string[]): string =>
  execFileSync(process.execPath, ['--env-file-if-exists=.env', 'scripts/seed.ts', ...args], {
    cwd: root,
    env,
    encoding: 'utf8'
  })

/**
 * Migrates the database and saves the Homes to it with the code in the directory, then screenshots the pages asked for,
 * or serves those of the Home shown with `--serve`.
 */
const screenshotOrServe = async (root: string): Promise<void> => {
  const db = drizzle({ connection: { url: env.DATABASE_URL, onnotice: () => {} } })
  try {
    await migrate(db, { migrationsFolder: join(root, 'drizzle') })
  } finally {
    await db.$client.end()
  }
  // Before the Home shown, which so replaces one of its Name.
  for (const file of filesBeside) seed(root, [file])
  const homePages = seed(root, seedArguments)
    .trim()
    .split('\n')
    .map((line): Page => {
      const [, path, name] = /^(\/\S*) (.+)$/.exec(line) ?? []
      if (path === undefined || name === undefined) throw new Error(`\`scripts/seed.ts\` printed no page: ${line}`)
      return { name, path }
    })
  if (options.shouldServe) {
    await serve(root, port => serveUntilStopped(homePages, port))
    return
  }
  // Without `--beside` the run's database holds only the Home shown, so the start page lists it alone.
  const pages =
    options.path === undefined
      ? pagesToScreenshot(homePages, parts)
      : [{ imageName: imageNameOfPath(options.path), path: options.path, status: 200 }]
  if (pages.length === 0) throw new Error(`No page's image name contains any of ${parts?.join(',')}.`)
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
