// Screenshots the pages of a Home in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. It migrates the database as the working tree's migrations say, saves the Home, by default the sample
// Home, in place of any saved under its name, and serves its pages from a dev server of its own on port 3100, logging to
// <dir>/vite.log, so a dev server on port 3000 can keep running. `--file <path>` takes the Home in that JSON file in
// place of the sample Home, `--only <part>,<part>` only the pages whose image name contains one of the parts, and
// `--narrow` each page a second time on a narrow screen, as `<name>-narrow.png`.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { z } from 'zod'
import { slugOf } from '../src/domain/index.ts'
import { db } from '../src/lib/db.server.ts'
import { sampleHome } from './sample-home.ts'
import { seedHome } from './seed-home.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { file: { type: 'string' }, only: { type: 'string' }, narrow: { type: 'boolean', default: false } }
})
const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(positionals)
const home: unknown = values.file === undefined ? sampleHome : JSON.parse(readFileSync(values.file, 'utf8'))
const parts = values.only?.split(',')
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 3100
const output = resolve(directory)
const log = join(output, 'vite.log')

interface Screen {
  /** Follows the page's name in its image's name. */
  suffix: string
  size: string
}

// Headless Chrome lays a page out at least 500 px wide and only crops the image to a narrower window, so the narrow
// screen is as narrow as a page gets laid out: a phone's 390 px would show a layout 500 px wide.
const screens: Screen[] = [
  { suffix: '', size: '1280,800' },
  ...(values.narrow ? [{ suffix: '-narrow', size: '500,844' }] : [])
]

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

interface Page {
  /** The image's name, without the screen's suffix. */
  name: string
  path: string
}

/** Screenshots each page from the dev server on each screen. */
const screenshotPages = async (pages: Page[]): Promise<void> => {
  for (const page of pages) {
    const url = `http://localhost:${port}${page.path}`
    // The first answer also warms the server up.
    const status = await statusOnceUp(url)
    if (status !== 200) throw new Error(`${url} answers ${status}: see ${log}`)
    for (const { suffix, size } of screens) {
      const file = join(output, `${page.name}${suffix}.png`)
      // Chrome can end without an image and without an error, so an image from an earlier run must not stand in for one.
      rmSync(file, { force: true })
      // Headless Chrome draws WebGL only through SwiftShader; the virtual time budget lets the scene render first.
      execFileSync(
        chrome,
        [
          '--headless=new',
          `--user-data-dir=${join(tmpdir(), 'dryfit-screenshot-chrome')}`,
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--hide-scrollbars',
          `--window-size=${size}`,
          '--virtual-time-budget=20000',
          `--screenshot=${file}`,
          url
        ],
        { stdio: 'ignore' }
      )
      if (!existsSync(file)) throw new Error(`Chrome saved no image of ${url} at ${size}.`)
      console.log(file)
    }
  }
}

/** Serves the app from the directory while the Home's pages are screenshot, and stops the server once it is done. */
const serveAndScreenshot = async (root: string, pages: Page[]): Promise<void> => {
  // A server left over from an earlier run would answer in place of this one.
  if (
    await fetch(`http://localhost:${port}`).then(
      () => true,
      () => false
    )
  )
    throw new Error(`Port ${port} is taken: stop what serves it first.`)
  const logFile = openSync(log, 'w')
  const server = spawn(
    join(root, 'node_modules/.bin/vite'),
    ['dev', '--port', String(port), '--strictPort', '--bypass-lock'],
    {
      cwd: root,
      stdio: ['ignore', logFile, logFile]
    }
  )
  // Listening at once turns a failed start into a rejection instead of a crash.
  const exited = once(server, 'exit')
  try {
    await screenshotPages(pages)
  } finally {
    server.kill()
    await exited.catch(() => undefined)
  }
}

mkdirSync(output, { recursive: true })
try {
  // With the working tree's migrations, as the Home is saved with its code.
  await migrate(db, { migrationsFolder: 'drizzle' })
  // Saved first, so an invalid Home or parts that name no page fail before a server starts.
  const pages = (await seedHome(home))
    .map(({ name, path }) => ({ name: slugOf(name), path }))
    .filter(({ name }) => parts === undefined || parts.some(part => name.includes(part)))
  if (pages.length === 0) throw new Error(`No page's image name contains any of ${values.only}.`)
  if (ref) {
    const worktree = mkdtempSync(join(tmpdir(), 'screenshot-'))
    execFileSync('git', ['worktree', 'add', '--detach', worktree, ref])
    try {
      // Installed, not linked: pnpm relinks a linked node_modules to the worktree, which breaks it once the worktree is gone.
      execFileSync('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: worktree })
      await serveAndScreenshot(worktree, pages)
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', worktree])
    }
  } else await serveAndScreenshot('.', pages)
} finally {
  await db.$client.end()
}
