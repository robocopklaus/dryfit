// Screenshots every sample Room in the running app: `pnpm screenshot <dir> [ref]`, at the git ref or, without one, in
// the working tree. It saves the Rooms in a Home of its own, deleted afterwards, and serves them from a dev server of
// its own on port 3100, so a dev server on port 3000 can keep running.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { db, deleteHome, saveHome, saveRoom, saveStorey } from '../src/lib/db.server.ts'
import { atticBedroom, atticStudy, coveredBalcony, kitchen, kitchenDiner, livingRoom } from './sample-data.ts'

const [directory, ref] = z.tuple([z.string().min(1)], z.string().min(1)).parse(process.argv.slice(2))
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 3100
const output = resolve(directory)
mkdirSync(output, { recursive: true })

const tree = ref ? mkdtempSync(join(tmpdir(), 'screenshot-')) : '.'
if (ref) {
  execFileSync('git', ['worktree', 'add', '--detach', tree, ref])
  // Installed, not linked: pnpm relinks a linked node_modules to the worktree, which breaks it once the worktree is gone.
  execFileSync('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: tree })
}
const server = spawn(
  join(tree, 'node_modules/.bin/vite'),
  ['dev', '--port', String(port), '--strictPort', '--bypass-lock'],
  { cwd: tree, stdio: 'ignore' }
)
const homeId = await saveHome({ name: 'Screenshot home' })
try {
  const storeyId = await saveStorey(homeId, { name: 'Ground floor', elevation: 0 })
  for (const room of [kitchen, coveredBalcony, livingRoom, atticStudy, kitchenDiner, atticBedroom]) {
    const url = `http://localhost:${port}/rooms/${await saveRoom(storeyId, room)}`
    // The first answer also warms the server up.
    let status = 0
    for (let attempt = 0; attempt < 60 && status !== 200; attempt++) {
      status = await fetch(url).then(
        response => response.status,
        () => 0
      )
      if (status !== 200) await sleep(1000)
    }
    if (status !== 200) throw new Error(`${url} answers ${status}`)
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
  server.kill()
  await deleteHome(homeId)
  await db.$client.end()
  if (ref) execFileSync('git', ['worktree', 'remove', '--force', tree])
}
