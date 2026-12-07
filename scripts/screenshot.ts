// Screenshots every sample Room in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. It saves the Rooms in a Home of its own, deleted afterwards, and serves them from a dev server of
// its own on port 3100, logging to <dir>/vite.log, so a dev server on port 3000 can keep running.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, openSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { db, deleteHome, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { sampleRooms } from './sample-data.ts'

const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(process.argv.slice(2))
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 3100
const output = resolve(directory)
const log = join(output, 'vite.log')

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

/** Saves the sample Rooms in a Home of its own and screenshots each from the dev server, deleting the Home afterwards. */
const screenshotRooms = async (): Promise<void> => {
  const homeId = await saveHome({ name: 'Screenshot home' })
  try {
    const storeyId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
    for (const room of sampleRooms) {
      const url = `http://localhost:${port}/rooms/${await saveRoom(storeyId, room)}`
      // The first answer also warms the server up.
      const status = await statusOnceUp(url)
      if (status !== 200) throw new Error(`${url} answers ${status}: see ${log}`)
      const file = join(output, `${room.name.toLowerCase().replaceAll(' ', '-')}.png`)
      // Headless Chrome draws WebGL only through SwiftShader; the virtual time budget lets the scene render first.
      execFileSync(
        chrome,
        [
          '--headless=new',
          `--user-data-dir=${join(tmpdir(), 'dryfit-screenshot-chrome')}`,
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
  } finally {
    await deleteHome(homeId)
  }
}

/** Serves the app from the directory while the sample Rooms are screenshot, and stops the server once it is done. */
const serveAndScreenshot = async (root: string): Promise<void> => {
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
    await screenshotRooms()
  } finally {
    server.kill()
    await exited.catch(() => undefined)
  }
}

mkdirSync(output, { recursive: true })
try {
  if (ref) {
    const worktree = mkdtempSync(join(tmpdir(), 'screenshot-'))
    execFileSync('git', ['worktree', 'add', '--detach', worktree, ref])
    try {
      // Installed, not linked: pnpm relinks a linked node_modules to the worktree, which breaks it once the worktree is gone.
      execFileSync('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: worktree })
      await serveAndScreenshot(worktree)
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', worktree])
    }
  } else await serveAndScreenshot('.')
} finally {
  await db.$client.end()
}
