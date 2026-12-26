/**
 * Drives a page a local server serves through `openChrome`. `screenshot.test.ts` drives the app's own pages, which
 * hydrate after they load.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { openChrome } from './chrome.ts'
import { saveFrames } from './frames.ts'
import { newDirectory } from './new-directory.ts'

/** Serves the page on a port of its own and gives its URL to the function, until that is done with it. */
const servePage = async (html: string, visit: (url: string) => Promise<void>): Promise<void> => {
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
  servePage(page, async url => {
    const directory = newDirectory()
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
      assert.deepEqual(await browser.send('Runtime.evaluate', { expression: '1 + 1' }), {
        result: { type: 'number', value: 2, description: '2' }
      })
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
    }
  }))

test('clicks the one link, button or menu item that shows under a name with the mouse, links to one address counting as one, unless something covers it', () =>
  servePage(
    `<!doctype html><title>Clicked</title>
    <button>Twice</button><button>Twice</button><button hidden>Pick</button><button style="visibility: hidden">Pick</button>
    <a href="#attic">Attic</a><a href="#attic">Attic</a><a href="#here">Apart</a><a href="#there">Apart</a>
    <p style="width: 6em">Some text <a href="#wrapped">wrapped link</a></p>
    <button aria-label="Pick" style="margin-top: 2000px">x</button><button id="under">Under</button><p>Text</p>
    <div style="position: fixed; inset: 0" hidden></div>
    <output></output><script>
      addEventListener('pointerdown', event => { document.querySelector('output').textContent = event.target.ariaLabel + event.isTrusted })
    </script>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await browser.open(url)
        // It lies below the window's end, beside a hidden one of that name.
        await browser.click('Pick')
        assert.equal(await browser.evaluate(`document.querySelector('output').textContent`), 'Picktrue')
        // The middle of the box around both its lines lies on neither.
        await browser.click('wrapped link')
        assert.equal(await browser.evaluate('location.hash'), '#wrapped')
        await browser.click('Attic')
        assert.equal(await browser.evaluate('location.hash'), '#attic')
        await assert.rejects(browser.click('Apart'), { message: 'click found 2 elements named Apart.' })
        await assert.rejects(browser.click('Twice'), { message: 'click found 2 elements named Twice.' })
        await assert.rejects(browser.click('Text'), { message: 'click found 0 elements named Text.' })
        await browser.evaluate(`void (document.querySelector('div').hidden = false)`)
        await assert.rejects(browser.click('Under'), { message: 'Under is covered or off the screen.' })
      } finally {
        await browser.close()
      }
    }
  ))

test('waits for the page a click reloads shortly after', () =>
  servePage(
    `<!doctype html><title>Reloaded</title><button onclick="setTimeout(() => location.reload(), 20)">Reload</button>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await browser.open(url)
        await browser.click('Reload')
        assert.equal(await browser.evaluate(`performance.getEntriesByType('navigation')[0].type`), 'reload')
      } finally {
        await browser.close()
      }
    }
  ))

test('opens a page only once nothing in it is busy, such as a 3D view loading a model', () =>
  servePage(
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

// Unfolds from 0 to 100 px in a second, and is as wide as 50 px where a person asks for reduced motion.
const moving = `<!doctype html><title>Moving</title><style>
  @keyframes unfold { from { width: 0 } to { width: 100px } }
  body { margin: 0 } div { width: 50px; height: 100px; background: #000 }
  @media (prefers-reduced-motion: no-preference) { div { animation: unfold 1s linear infinite } }
</style><div></div><script>document.title = 'Scripted'</script>`

/** What the page shows of the moving one: how wide it is, its title and whether it is dark. */
const shown = `[document.querySelector('div').offsetWidth, document.title, matchMedia('(prefers-color-scheme: dark)').matches]`

test('saves a page at each time of its animations, also with its scripts turned off', () =>
  servePage(moving, async url => {
    const directory = newDirectory()
    const browser = await openChrome({ width: 200, height: 100, hasScripts: false })
    try {
      await browser.open(url)
      await saveFrames(browser, directory, [250, 750])
      assert.deepEqual(readdirSync(directory).toSorted(), ['250ms.png', '750ms.png', 'sheets'])
      assert.deepEqual(readdirSync(join(directory, 'sheets')), ['sheet-1.png'])
      assert.deepEqual(await browser.evaluate(shown), [75, 'Moving', false])
      const [early, late] = ['250ms.png', '750ms.png'].map(name => readFileSync(join(directory, name)))
      assert.notDeepEqual(early, late)
    } finally {
      await browser.close()
    }
  }))

test('opens a page as a person who asks for reduced motion sees it, in the colour scheme asked for', () =>
  servePage(moving, async url => {
    const browser = await openChrome({ width: 200, height: 100, isDark: true, isReducedMotion: true })
    try {
      await browser.open(url)
      assert.deepEqual(await browser.evaluate(shown), [50, 'Scripted', true])
    } finally {
      await browser.close()
    }
  }))
