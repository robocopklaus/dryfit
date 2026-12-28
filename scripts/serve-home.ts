import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { assertDropped } from './assert-dropped.ts'
import { newDirectory } from './new-directory.ts'

export interface ServedHome {
  /** The server's URL, without a slash at its end. */
  url: string
  /** What the run printed, up to the line that says how to stop it. */
  lines: string[]
  pid: number | undefined
}

/**
 * Serves a Home with `pnpm screenshot <dir> --serve` and the further options, by default the sample Home, and gives it to
 * the function. Once that is done with it, it stops the server and asserts that the run ends well and drops its database.
 */
export const serveHome = async (options: string[], visit: (served: ServedHome) => Promise<void>): Promise<void> => {
  const server = spawn(process.execPath, ['scripts/screenshot.ts', newDirectory(), '--serve', ...options], {
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const exited = once(server, 'exit')
  try {
    const lines: string[] = []
    for await (const line of createInterface({ input: server.stdout })) {
      lines.push(line)
      if (line.startsWith('Stop it with')) break
    }
    const [url] = lines
    assert.ok(url && /^http:\/\/localhost:\d+$/.test(url), lines.join('\n'))
    await visit({ url, lines, pid: server.pid })
  } finally {
    server.kill()
    const [code] = await exited
    assert.equal(code, 0)
  }
  await assertDropped(server.pid)
}
