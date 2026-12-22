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

/** Serves the page on a port of its own and gives its URL to the function, until that is done with it. */
const whileServing = async (html: string, visit: (url: string) => Promise<void>): Promise<void> => {
  const server = createServer((_request, response) => response.end(html)).listen(0)
  const { port } = z.object({ port: z.int() }).parse(server.address())
  try {
    await visit(`http://localhost:${port}/`)
  } finally {
    server.close()
  }
}

// Shows the last key pressed, with ⌘ if held.
const page = `<!doctype html><title>Driven</title><output></output><script>
  addEventListener('keydown', event => { document.querySelector('output').textContent = (event.metaKey ? 'Meta+' : '') + event.key })
</script>`

test('opens a page at the size, colour scheme and locale asked for, presses keys', () =>
  whileServing(page, async url => {
    const directory = mkdtempSync(join(tmpdir(), 'chrome-test-'))
    const browser = await openChrome({ width: 390, height: 700, isDark: true, locale: 'de' })
    try {
      await browser.open(url)
      assert.deepEqual(
        await browser.evaluate(
          `[innerWidth, innerHeight, matchMedia('(prefers-color-scheme: dark)').matches, navigator.language]`
        ),
        [390, 700, true, 'de']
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
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [390, 700])
    } finally {
      await browser.close()
      rmSync(directory, { recursive: true })
    }
  }))

test('opens a page only once nothing in it is busy, such as a 3D view loading a model', () =>
  whileServing(
    `<!doctype html><title>Busy</title><main aria-busy="true"></main><script>
      setTimeout(() => document.querySelector('main').removeAttribute('aria-busy'), 1000)
    </script>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await browser.open(url)
        assert.equal(await browser.evaluate(`document.querySelectorAll('[aria-busy]').length`), 0)
      } finally {
        await browser.close()
      }
    }
  ))
