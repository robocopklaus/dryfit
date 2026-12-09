// Screenshots every page of the sample Home in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or,
// without one, in the working tree. It creates a database of its own beside the one `.env` names, migrates it and saves
// the sample Home to it with that code's own migrations and `pnpm seed`, serves the pages from a dev server of its own
// on a free port, logging to <dir>/vite.log, and drops the database once done, or at the next run if it was killed. The
// dev database, a dev server on port 3000 and other runs at the same time are left alone.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, openSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { z } from 'zod'
import { slugOf } from '../src/domain/index.ts'
import { databaseUrl } from '../src/lib/db.server.ts'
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

const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(process.argv.slice(2))
/** #121, the first commit whose `pnpm seed` prints every page of the sample Home. */
const firstFullSeed = 'a34e418'
if (ref && spawnSync('git', ['merge-base', '--is-ancestor', firstFullSeed, ref]).status === 1)
  throw new Error(`${ref} predates #121: screenshot it with its own script, from a worktree of it.`)
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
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
}

/** The status the page at the URL answers with once the dev server is up, after at most a minute. */
const statusOnceUp = async (url: string): Promise<number> => {
  let status = 0
  for (let attempt = 0; attempt < 60 && status !== 200; attempt++) {
    status = await fetch(url).then(
      response => response.status,
      () => 0
    )
    if (status !== 200) await sleep(1000)
  }
  return status
}

/** Screenshots each page from the dev server on the port. */
const screenshotPages = async (pages: Page[], port: number): Promise<void> => {
  for (const page of pages) {
    const url = `http://localhost:${port}${page.path}`
    // The first answer also warms the server up.
    const status = await statusOnceUp(url)
    if (status !== 200) throw new Error(`${url} answers ${status}: see ${log}`)
    const file = join(output, `${slugOf(page.name)}.png`)
    // Headless Chrome draws WebGL only through SwiftShader; the virtual time budget lets the scene render first.
    execFileSync(
      chrome,
      [
        '--headless=new',
        `--user-data-dir=${join(runDirectory, 'chrome')}`,
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--hide-scrollbars',
        '--window-size=1280,800',
        '--virtual-time-budget=20000',
        `--screenshot=${file}`,
        url
      ],
      { stdio: 'ignore' }
    )
    console.log(file)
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

/** Migrates the database and saves the sample Home to it with the code in the directory, then screenshots its pages. */
const screenshotCode = async (root: string): Promise<void> => {
  const db = drizzle({ connection: { url: env.DATABASE_URL, onnotice: () => {} } })
  try {
    await migrate(db, { migrationsFolder: join(root, 'drizzle') })
  } finally {
    await db.$client.end()
  }
  // `pnpm seed` prints the path and name of each page, one `<path> <name>` per line.
  const seedOutput = execFileSync('pnpm', ['--silent', 'seed'], { cwd: root, env, encoding: 'utf8' })
  const pages = seedOutput
    .trim()
    .split('\n')
    .map(line => {
      const [, path, name] = /^(\/\S*) (.+)$/.exec(line) ?? []
      if (path === undefined || name === undefined) throw new Error(`\`pnpm seed\` printed no page: ${line}`)
      return { name, path }
    })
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
