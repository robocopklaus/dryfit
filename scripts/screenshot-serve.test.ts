/**
 * Pins what `pnpm screenshot <dir> --serve` serves, that `openChrome` drives its pages, that another run counts it, and
 * that it drops its database once stopped. As the app runs here, it also pins where the links of the start page, the
 * not-found page and a Home's breadcrumb and menu lead, and that the start page's left sidebar shows a Home's long Name
 * whole.
 * Split from `screenshot.test.ts`, so that the two, both among the slowest test files, run at the same time.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { rowHeightsOf } from './row-heights.ts'
import { serveHome } from './serve-home.ts'

/** What the left sidebar's top reads, and whether it opens a menu. */
const sidebarTop = `(top => [top.textContent, top.querySelector('[aria-haspopup=menu]') !== null])(
  document.querySelector('[data-slot=sidebar][data-side=left] [data-slot=sidebar-header]')
)`

test('serves the sample Home from a database of its own until stopped, then drops the database', t =>
  serveHome([], async ({ url, lines, pid }) => {
    assert.equal(lines.at(-1), `Stop it with \`kill ${pid}\`, which drops its database.`)
    assert.ok(lines.includes(`${url}/homes/sample-home/storeys/attic/rooms/study Study`), lines.join('\n'))
    // The run's database holds only the sample Home, so the start page leads to it.
    const start = await fetch(url, { redirect: 'manual' })
    assert.deepEqual([start.status, start.headers.get('location')], [307, '/homes/sample-home'])
    await t.test('a page it serves takes a click in Chrome once opened, after another page', async () => {
      const browser = await openChrome({ width: 390, height: 844 })
      try {
        await browser.open(`${url}/homes/sample-home`)
        await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study?furnishing=reading-corner`)
        await browser.click('Toggle details')
        assert.deepEqual(
          await browser.page.evaluate(`[
            [...document.querySelectorAll('[role=dialog] h2')].map(heading => heading.textContent),
            document.getAnimations().filter(animation => animation.playState === 'running').length
          ]`),
          [['Details'], 0]
        )
      } finally {
        await browser.close()
      }
    })
    await t.test(
      'the not-found page’s link to the Homes opens the only one, without a menu to others, and back returns from there',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800 })
        try {
          await browser.open(`${url}/no-such-page`)
          await browser.click('Homes')
          assert.equal(await browser.page.evaluate('location.pathname'), '/homes/sample-home')
          assert.deepEqual(await browser.page.evaluate(sidebarTop), ['Sample home', false])
          assert.equal(
            await browser.page.evaluate(`new Promise(resolve => {
            const look = () => document.querySelector('h1')?.textContent === 'Page not found'
              ? resolve(location.pathname)
              : requestAnimationFrame(look)
            history.back()
            look()
          })`),
            '/no-such-page'
          )
        } finally {
          await browser.close()
        }
      }
    )
    await t.test('another run says that this one uses the machine too', () => {
      const { stderr } = spawnSync(
        process.execPath,
        ['scripts/screenshot.ts', newDirectory(), '--only', 'no-such-page'],
        {
          encoding: 'utf8',
          timeout: 60_000
        }
      )
      assert.match(stderr, /^Other runs of `pnpm screenshot` on this machine: [1-9]/)
    })
  }))

test('with a second Home the start page lists both, and a Home’s breadcrumb and menu lead back to it', () =>
  serveHome(['--beside', 'scripts/extreme-home.json'], async ({ url }) => {
    const homes = [
      ['/homes/extreme-home-with-a-very-long-name', 'Extreme home with a very long Name'],
      ['/homes/sample-home', 'Sample home']
    ]
    const browser = await openChrome({ width: 1280, height: 800 })
    const linksIn = (part: string): Promise<unknown> =>
      browser.page.evaluate(
        `[...document.querySelectorAll('${part} a')].map(link => [link.getAttribute('href'), link.textContent])`
      )
    try {
      await browser.open(url)
      assert.equal(await browser.page.evaluate('location.pathname'), '/')
      assert.deepEqual(await linksIn('main'), homes)
      // The long Name takes two lines in the sidebar, and its row is as high as they need.
      const long = await rowHeightsOf(browser, 'Extreme home with a very long Name')
      assert.equal(long.shown, long.needed)
      const short = await rowHeightsOf(browser, 'Sample home')
      assert.ok(long.shown > short.shown, `${long.shown} px, as high as a Name of one line`)
      await browser.open(`${url}/homes/sample-home`)
      assert.deepEqual(await linksIn('nav[aria-label=Breadcrumb]'), [['/', 'Homes']])
      assert.deepEqual(await browser.page.evaluate(sidebarTop), ['Sample home', true])
      await browser.click('Sample home')
      assert.deepEqual(await linksIn('[role=menu]'), [...homes, ['/', 'Homes']])
    } finally {
      await browser.close()
    }
  }))

test('--serve takes none of the options that pick which pages to screenshot and how', () => {
  for (const option of [
    ['--only', 'homes'],
    ['--path', '/'],
    ['--clip', '0,0,1,1'],
    ['--narrow'],
    ['--dark'],
    ['--locale', 'de']
  ]) {
    const { status, stderr } = spawnSync(
      process.execPath,
      ['scripts/screenshot.ts', newDirectory(), '--serve', ...option],
      {
        encoding: 'utf8',
        // A run that took the option would serve until stopped.
        timeout: 30_000
      }
    )
    assert.equal(status, 1, option.join(' '))
    assert.match(stderr, new RegExp(`Error: --serve takes no ${option[0]}:`))
  }
})
