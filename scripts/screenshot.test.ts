/** Pins what `pnpm screenshot <dir> --serve` serves, and that it drops its database once stopped. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { databaseUrl } from '../src/lib/db.server.ts'
import { databaseNames } from './database-server.ts'

test('serves the sample Home from a database of its own until stopped, then drops the database', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'dryfit-serve-'))
  const server = spawn(process.execPath, ['scripts/screenshot.ts', directory, '--serve'], {
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const exited = once(server, 'exit')
  try {
    const lines: string[] = []
    for await (const line of createInterface({ input: server.stdout })) {
      lines.push(line)
      if (line.startsWith('Stop it with')) break
    }
    const [url] = /http:\/\/localhost:\d+/.exec(lines[0] ?? '') ?? []
    assert.ok(url, lines.join('\n'))
    assert.equal(lines.at(-1), `Stop it with \`kill ${server.pid}\`, which drops its database.`)
    assert.ok(lines.includes(`${url}/homes/sample-home/storeys/attic/rooms/study Study`), lines.join('\n'))
    const start = await fetch(url)
    assert.equal(start.status, 200)
    // The run's database holds only the sample Home, so the start page lists it alone.
    const homes = [...(await start.text()).matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><\/li>/g)]
    assert.deepEqual(
      homes.map(([, href, name]) => [href, name]),
      [['/homes/sample-home', 'Sample home']]
    )
  } finally {
    server.kill()
    const [code] = await exited
    assert.equal(code, 0)
    rmSync(directory, { recursive: true })
  }
  assert.deepEqual(await databaseNames(databaseUrl, `dryfit_screenshot_${server.pid}`), [])
})
