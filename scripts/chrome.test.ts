/**
 * Drives a page a local server serves through `openChrome`. `screenshot-serve.test.ts` drives the app's own pages, which
 * hydrate after they load. Also pins that Chrome makes no copy of itself.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { servePage } from './serve-page.ts'

/** The type of a pointer event, where it was, which buttons were held and whether a mouse or a finger made it. */
const eventSchema = z.tuple([z.string(), z.number(), z.number(), z.number(), z.string()])

test('opens a page at the size, colour scheme and locale asked for', () =>
  servePage('<!doctype html><title>Opened</title>', async url => {
    const directory = newDirectory()
    const browser = await openChrome({ width: 390, height: 700, isDark: true, locale: 'de' })
    try {
      await browser.open(url)
      assert.deepEqual(
        await browser.page.evaluate(
          `[innerWidth, innerHeight, matchMedia('(prefers-color-scheme: dark)').matches, navigator.language]`
        ),
        [390, 700, true, 'de']
      )
      const file = join(directory, 'page.png')
      await browser.screenshot(file)
      const png = readFileSync(file)
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [390, 700])
    } finally {
      await browser.close()
    }
  }))

test('clicks the one link, button or menu item of an accessible name, unless several show or something covers it', () =>
  servePage(
    `<!doctype html><title>Clicked</title><button>Twice</button><button title="Second">Twice</button><button hidden>Pick</button>
    <button aria-label="Pick">x</button><button id="under">Under</button><a href="#study"><b>Study</b> <i>Fits</i></a>
    <div style="position: fixed; inset: 0" hidden></div><output></output><script>
      addEventListener('click', event => { document.querySelector('output').textContent = event.target.ariaLabel ?? event.target.title })
    </script>`,
    async url => {
      const browser = await openChrome({ width: 500, height: 700 })
      try {
        await browser.open(url)
        await browser.click('Pick')
        assert.equal(await browser.page.evaluate(`document.querySelector('output').textContent`), 'Pick')
        await browser.click('Study Fits')
        assert.equal(await browser.page.evaluate('location.hash'), '#study')
        await assert.rejects(browser.click('Twice'), { message: /resolved to 2 elements/ })
        await browser.click(browser.page.getByRole('button', { name: 'Twice' }).last())
        assert.equal(await browser.page.evaluate(`document.querySelector('output').textContent`), 'Second')
        await browser.page.evaluate(`void (document.querySelector('div').hidden = false)`)
        await assert.rejects(browser.click('Under'), {
          message: /Timeout 5000ms exceeded[^]*intercepts pointer events/
        })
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
        const [hover, down, ...rest] = z.array(eventSchema).parse(await browser.page.evaluate('seen.splice(0)'))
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
        const still = z.array(eventSchema).parse(await browser.page.evaluate('seen.splice(0)'))
        // `drag` also moves the held mouse in place.
        assert.deepEqual(
          still.filter(([type, , , buttons]) => type !== 'pointermove' || buttons === 0),
          [
            ['pointermove', 50, 60, 0, 'mouse'],
            ['pointerdown', 50, 60, 1, 'mouse'],
            ['pointerup', 50, 60, 0, 'mouse'],
            ['click', 50, 60, 0, 'mouse']
          ]
        )
        // Out and back, as a hand that turns a 3D view and changes its mind.
        await browser.drag([100, 200], [300, 100], [100, 200])
        const back = z.array(eventSchema).parse(await browser.page.evaluate('seen.splice(0)'))
        assert.ok(back.some(([type, x, y]) => type === 'pointermove' && x === 300 && y === 100))
        assert.deepEqual(
          back.find(([type]) => type === 'pointerup'),
          ['pointerup', 100, 200, 0, 'mouse']
        )
        await browser.hover([70, 80])
        assert.deepEqual(await browser.page.evaluate('seen.splice(0)'), [['pointermove', 70, 80, 0, 'mouse']])
        await browser.tap([90, 95])
        const tapped = z.array(eventSchema).parse(await browser.page.evaluate('seen'))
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
        assert.equal(await browser.page.evaluate(`performance.getEntriesByType('navigation')[0].type`), 'reload')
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
        assert.equal(await browser.page.evaluate(`document.querySelectorAll('[aria-busy]').length`), 0)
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
          await browser.page.evaluate(
            `[document.title, ...['prefers-reduced-motion: reduce', 'prefers-color-scheme: dark'].map(query => matchMedia('(' + query + ')').matches)]`
          ),
          ['Served', true, true]
        )
      } finally {
        await browser.close()
      }
    }
  ))

test('opens a page with its scripts turned off only once it has loaded', async () => {
  const server = createServer((_request, response) => {
    response.write('<!doctype html><title>Slow</title><p>First</p>')
    setTimeout(() => response.end('<p>Last</p>'), 500)
  }).listen(0)
  const { port } = z.object({ port: z.int() }).parse(server.address())
  const browser = await openChrome({ width: 200, height: 100, hasScripts: false })
  try {
    await browser.open(`http://localhost:${port}/`)
    assert.equal(await browser.page.evaluate('document.body.textContent'), 'FirstLast')
  } finally {
    await browser.close()
    server.close()
  }
})

test(
  'makes no copy of Chrome, which a killed run would leave behind',
  { skip: process.platform !== 'darwin' && 'Chrome copies itself on macOS only' },
  async () => {
    const temporaryDirectory = execFileSync('getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8' }).trim()
    const copiesDirectory = join(temporaryDirectory, '../X/com.google.Chrome.code_sign_clone')
    const copies = (): string[] => (existsSync(copiesDirectory) ? readdirSync(copiesDirectory) : [])
    const before = new Set(copies())
    // Nothing tells whose copy one is, and other Chromes may start meanwhile, but hardly as many as here.
    const count = 5
    const browsers = await Promise.all(Array.from({ length: count }, () => openChrome({ width: 200, height: 100 })))
    // While they run, as closing one removes its copy, but killing it does not.
    const added = copies().filter(copy => !before.has(copy))
    await Promise.all(browsers.map(browser => browser.close()))
    assert.ok(added.length < count, `made in ${copiesDirectory}: ${added.join(', ')}`)
  }
)
