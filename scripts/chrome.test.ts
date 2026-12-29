/**
 * Drives a page a local server serves through `openChrome`. `screenshot-serve.test.ts` drives the app's own pages, which
 * hydrate after they load. Also pins that Chrome leaves no copy of itself behind.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { servePage } from './serve-page.ts'

/** The type of a pointer event, where it was, which buttons were held and whether a mouse or a finger made it. */
const eventSchema = z.tuple([z.string(), z.number(), z.number(), z.number(), z.string()])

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
      await assert.rejects(browser.evaluate(`document.querySelector('nav').click()`), {
        message: /^document\.querySelector\('nav'\)\.click\(\): TypeError: Cannot read properties of null/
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
    <svg width="40" height="20"><a href="#balcony" aria-label="Balcony"><rect width="40" height="20" /></a></svg>
    <p style="width: 6em">Some text <a href="#wrapped">wrapped link</a></p>
    <button aria-label="Pick" style="margin-top: 2000px">x</button><button id="under">Under</button><p>Text</p>
    <div style="position: fixed; inset: 0" hidden><a href="#balcony">Balcony</a></div>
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
        for (const name of ['Under', 'Attic'])
          await assert.rejects(browser.click(name), { message: `${name} is covered or off the screen.` })
        // As in an open sheet, over the link of the Plan's drawing to the same address.
        await browser.click('Balcony')
        assert.equal(await browser.evaluate('location.hash'), '#balcony')
      } finally {
        await browser.close()
      }
    }
  ))

test('drags with the mouse from one point to another and on, clicks at a point dragged to itself, and hovers and taps at a point', () =>
  servePage(
    `<!doctype html><title>Dragged</title><script>
      const seen = []
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click'])
        addEventListener(type, ({ x, y, buttons, pointerType }) => seen.push([type, x, y, buttons, pointerType]))
    </script>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await browser.open(url)
        await browser.drag([100, 200], [300, 100])
        const [hover, down, ...rest] = z.array(eventSchema).parse(await browser.evaluate('seen.splice(0)'))
        assert.deepEqual(
          [hover, down],
          [
            ['pointermove', 100, 200, 0, 'mouse'],
            ['pointerdown', 100, 200, 1, 'mouse']
          ]
        )
        const moves = rest.filter(([type]) => type === 'pointermove')
        // A page that tells a drag from a click by how far the pointer moved sees it on the way too.
        assert.ok(moves.length > 1)
        assert.ok(moves.every(([, , , buttons]) => buttons === 1))
        assert.deepEqual(moves.at(-1), ['pointermove', 300, 100, 1, 'mouse'])
        assert.deepEqual(
          rest.find(([type]) => type === 'pointerup'),
          ['pointerup', 300, 100, 0, 'mouse']
        )
        await browser.drag([50, 60], [50, 60])
        assert.deepEqual(await browser.evaluate('seen.splice(0)'), [
          ['pointermove', 50, 60, 0, 'mouse'],
          ['pointerdown', 50, 60, 1, 'mouse'],
          ['pointerup', 50, 60, 0, 'mouse'],
          ['click', 50, 60, 0, 'mouse']
        ])
        // Out and back, as a hand that turns a 3D view and changes its mind.
        await browser.drag([100, 200], [300, 100], [100, 200])
        const back = z.array(eventSchema).parse(await browser.evaluate('seen.splice(0)'))
        assert.ok(back.some(([type, x, y]) => type === 'pointermove' && x === 300 && y === 100))
        assert.deepEqual(
          back.find(([type]) => type === 'pointerup'),
          ['pointerup', 100, 200, 0, 'mouse']
        )
        await browser.hover([70, 80])
        assert.deepEqual(await browser.evaluate('seen.splice(0)'), [['pointermove', 70, 80, 0, 'mouse']])
        await browser.tap([90, 95])
        const tapped = z.array(eventSchema).parse(await browser.evaluate('seen'))
        assert.deepEqual(
          tapped.filter(([type]) => type !== 'pointermove').map(([type, x, y, , pointer]) => [type, x, y, pointer]),
          [
            ['pointerdown', 90, 95, 'touch'],
            ['pointerup', 90, 95, 'touch'],
            ['click', 90, 95, 'touch']
          ]
        )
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

test('refuses to open a page that throws an uncaught error, such as when it fails to hydrate, or logs one, also after a click, and opens the next one', () =>
  servePage(
    `<!doctype html><title>Broken</title><script>
      if (location.search === '?logged') console.error('Unmounted a root while rendering %s', 'Html')
      if (!location.search) throw new Error('Hydration failed')
    </script><button onclick="console.error('Lost its text')">Lose</button>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await assert.rejects(browser.open(url), { message: `${url} threw: Uncaught Error: Hydration failed` })
        await assert.rejects(browser.open(`${url}?logged`), {
          message: `${url}?logged logged: Unmounted a root while rendering %s Html`
        })
        await browser.open(`${url}?whole`)
        await assert.rejects(browser.click('Lose'), {
          message: 'The page after the click on Lose logged: Lost its text'
        })
      } finally {
        await browser.close()
      }
    }
  ))

test('opens a page with its scripts turned off, and as a person who asks for reduced motion sees it, in the colour scheme asked for', () =>
  servePage(
    `<!doctype html><title>Served</title><main aria-busy="true"></main><script>document.title = 'Scripted'</script>`,
    async url => {
      const browser = await openChrome({
        width: 200,
        height: 100,
        isDark: true,
        isReducedMotion: true,
        hasScripts: false
      })
      try {
        await browser.open(url)
        assert.deepEqual(
          await browser.evaluate(
            `[document.title, ...['prefers-reduced-motion: reduce', 'prefers-color-scheme: dark'].map(query => matchMedia('(' + query + ')').matches)]`
          ),
          ['Served', true, true]
        )
      } finally {
        await browser.close()
      }
    }
  ))

const openAndClose = async (): Promise<void> => (await openChrome({ width: 200, height: 100 })).close()

test(
  'leaves no copy of Chrome behind',
  { skip: process.platform !== 'darwin' && 'Chrome copies itself on macOS only' },
  async () => {
    const temporaryDirectory = execFileSync('getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8' }).trim()
    const copiesDirectory = join(temporaryDirectory, '../X/com.google.Chrome.code_sign_clone')
    const copies = (): string[] => (existsSync(copiesDirectory) ? readdirSync(copiesDirectory) : [])
    const before = new Set(copies())
    // Nothing tells whose copy one is, and other Chromes may start meanwhile, but hardly as many as here.
    const count = 5
    await Promise.all(Array.from({ length: count }, openAndClose))
    const added = copies().filter(copy => !before.has(copy))
    assert.ok(added.length < count, `left in ${copiesDirectory}: ${added.join(', ')}`)
  }
)
