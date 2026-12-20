/**
 * Drives a page a local server serves through `openChrome`. `screenshot.test.ts` drives the app's own pages, which
 * hydrate after they load.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { openChrome } from './chrome.ts'

// Shows the last key pressed, with ⌘ if held.
const page = `<!doctype html><title>Driven</title><output></output><script>
  addEventListener('keydown', event => { document.querySelector('output').textContent = (event.metaKey ? 'Meta+' : '') + event.key })
</script>`

test('opens a page at the size, colour scheme and locale asked for, presses keys', async () => {
  const server = createServer((_request, response) => response.end(page)).listen(0)
  const { port } = z.object({ port: z.int() }).parse(server.address())
  const directory = mkdtempSync(join(tmpdir(), 'chrome-test-'))
  const browser = await openChrome({ width: 500, height: 700, isDark: true, locale: 'de' })
  try {
    await browser.open(`http://localhost:${port}/`)
    assert.deepEqual(
      await browser.evaluate(
        `[innerWidth, innerHeight, matchMedia('(prefers-color-scheme: dark)').matches, navigator.language]`
      ),
      [500, 700, true, 'de']
    )
    // An expression with no value, such as a click, evaluates to `undefined`.
    assert.equal(await browser.evaluate(`document.querySelector('output').click()`), undefined)
    await browser.press('b', 'Meta')
    assert.equal(await browser.evaluate(`document.querySelector('output').textContent`), 'Meta+b')
    await browser.press('Tab')
    assert.equal(await browser.evaluate(`document.querySelector('output').textContent`), 'Tab')
    // A key it does not know would type its own name as text.
    await assert.rejects(browser.press('Backspace'), { message: 'press knows no key named Backspace.' })
    const file = join(directory, 'page.png')
    await browser.screenshot(file)
    const png = readFileSync(file)
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [500, 700])
  } finally {
    await browser.close()
    server.close()
    rmSync(directory, { recursive: true })
  }
})
