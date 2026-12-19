/** Drives a page a local server serves through `openChrome`, where Chrome is installed: CI's runner has none. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { chrome, openChrome } from './chrome.ts'

// Hydrates a while after it loads, as TanStack Start marks it, and only then shows the last key pressed, with ⌘ if held,
// and sets a cookie, as a page of the app does with its sidebar's state.
const page = `<!doctype html><title>Driven</title><output></output><script>
  self.$_TSR = {}
  addEventListener('load', () => setTimeout(() => {
    addEventListener('keydown', event => { document.querySelector('output').textContent = (event.metaKey ? 'Meta+' : '') + event.key })
    document.cookie = 'sidebar_state=false; path=/'
    delete self.$_TSR
  }, 1000))
</script>`

test(
  'opens a page at the size, colour scheme and locale asked for once it hydrates, presses keys and reads its cookies',
  { skip: !existsSync(chrome) },
  async () => {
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
      await browser.press('b', ['Meta'])
      assert.equal(await browser.evaluate(`document.querySelector('output').textContent`), 'Meta+b')
      await browser.press('Tab')
      assert.equal(await browser.evaluate(`document.querySelector('output').textContent`), 'Tab')
      assert.deepEqual(await browser.cookies(), { sidebar_state: 'false' })
      const file = join(directory, 'page.png')
      await browser.screenshot(file)
      const png = readFileSync(file)
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [500, 700])
    } finally {
      await browser.close()
      server.close()
      rmSync(directory, { recursive: true })
    }
  }
)
