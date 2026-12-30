/**
 * Pins what `pnpm screenshot <dir> --serve` serves, that `openChrome` drives its pages, that another run counts it, and
 * that it drops its database once stopped. As the app runs here, it also pins where the links of the app's frame lead,
 * that the start page's left sidebar shows a Home's long Name whole, the page's title and which labels a Plan shows.
 * Split from `screenshot.test.ts`, so that the two, both among the slowest test files, run at the same time.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { planLabelsOf } from './plan-labels.ts'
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
    await t.test('the not-found page’s link to the Homes opens the only one, and back returns from there', async () => {
      const browser = await openChrome({ width: 1280, height: 800 })
      try {
        await browser.open(`${url}/no-such-page`)
        await browser.click('Homes')
        assert.equal(await browser.page.evaluate('location.pathname'), '/homes/sample-home')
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
    })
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
    await t.test(
      'on a Room’s Plan the links to Storeys and Rooms keep the Plan, each Room with its Chosen Furnishing, and the title names the Furnishing shown',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
        const home = '/homes/sample-home'
        try {
          await browser.open(`${url}${home}/storeys/attic/rooms/study?view=plan&furnishing=reading-corner&piece=2`)
          assert.equal(
            await browser.page.evaluate('document.title'),
            'Reading corner · Study · Attic · Sample home – DryFit'
          )
          const linksIn = (part: string): Promise<unknown> =>
            browser.page.evaluate(
              `[...document.querySelectorAll('${part} a')].map(link => link.getAttribute('href') + (link.ariaCurrent ? ' current' : ''))`
            )
          assert.deepEqual(await linksIn('[data-slot=sidebar][data-side=left]'), [
            home,
            `${home}/storeys/attic?view=plan`,
            `${home}/storeys/attic/rooms/bedroom?view=plan`,
            `${home}/storeys/attic/rooms/study?view=plan&furnishing=sideboards current`,
            `${home}/storeys/ground-floor?view=plan`,
            `${home}/storeys/ground-floor/rooms/balcony?view=plan&furnishing=bench`,
            `${home}/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=small-table`,
            `${home}/storeys/ground-floor/rooms/kitchen-diner?view=plan`,
            `${home}/storeys/ground-floor/rooms/living-room?view=plan`,
            `${home}/storeys/cellar?view=plan`,
            `${home}/storeys/cellar/rooms/storage-room?view=plan`
          ])
          assert.deepEqual(await linksIn('nav[aria-label=Breadcrumb]'), [home, `${home}/storeys/attic?view=plan`])
          assert.deepEqual(await browser.page.evaluate(sidebarTop), ['Sample home', false])
        } finally {
          await browser.close()
        }
      }
    )
    await t.test(
      'a Room’s details link each line of what does not fit and each Product to its Piece, those of the one picked marked and unpicking it',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
        const rooms = '/homes/sample-home/storeys'
        /** The name, address and mark of each link in the part of the right sidebar. */
        const linksIn = (part: string): Promise<unknown> =>
          browser.page.evaluate(
            `[...document.querySelectorAll('[data-slot=sidebar][data-side=right] ${part} a')].map(link => [link.ariaLabel ?? link.textContent, link.getAttribute('href'), link.ariaCurrent === 'true'])`
          )
        try {
          const study = `${rooms}/attic/rooms/study?view=plan&furnishing=reading-corner`
          await browser.open(`${url}${study}&piece=2`)
          assert.deepEqual(await linksIn('[role=alert]'), [
            ['Sideboard reaches above the ceiling', `${study}&piece=1`, false],
            ['Armchair runs into column 1', study, true],
            ['Armchair runs into Side table 3', study, true],
            ['Side table runs into Armchair 2', `${study}&piece=3`, false]
          ])
          assert.deepEqual(await linksIn('table'), [
            ['Sideboard', `${study}&piece=1`, false],
            ['Armchair', study, true],
            ['Side table', `${study}&piece=3`, false]
          ])
          const kitchen = `${rooms}/ground-floor/rooms/kitchen?furnishing=tight-pantry`
          await browser.open(`${url}${kitchen}`)
          assert.deepEqual(await linksIn('table'), [
            ['Tall cabinet 1', `${kitchen}&piece=1`, false],
            ['Tall cabinet 3', `${kitchen}&piece=3`, false],
            ['Side table', `${kitchen}&piece=2`, false]
          ])
        } finally {
          await browser.close()
        }
      }
    )
    await t.test('a Plan’s labels are those that fit, with the line below it, and a 3D view has none', async () => {
      const bedroom = `${url}/homes/sample-home/storeys/attic/rooms/bedroom`
      const lengths = ['0.40', '0.80', '1.00', '1.40', '1.40', '11.5 m²', '2.20', '3.20', '3.20', '3.60', '3.60']
      const below = 'Pick a piece to see its distances'
      const labels = {
        // On a phone's screen a Side table is too narrow for its Name, so its number stands alone.
        1280: [...lengths, below, 'Shelf', 'Side table 1', 'Side table 2'],
        390: [...lengths, '1', '2', below, 'Shelf'].toSorted()
      }
      for (const [width, expected] of Object.entries(labels)) {
        const browser = await openChrome({ width: Number(width), height: 844 })
        try {
          await browser.open(`${bedroom}?view=plan&furnishing=side-tables`)
          assert.deepEqual(await planLabelsOf(browser), expected)
          await browser.open(bedroom)
          assert.deepEqual(await planLabelsOf(browser), [])
        } finally {
          await browser.close()
        }
      }
    })
    await t.test('a Piece with barrier tape shows only its number where its Name would touch the tape', async () => {
      const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
      const corner = `${url}/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=reading-corner`
      try {
        for (const page of [corner, `${corner}&piece=3`]) {
          await browser.open(page)
          const labels = await planLabelsOf(browser)
          assert.deepEqual(
            ['3', 'Armchair 2', 'Side table 3', 'Sideboard'].filter(label => labels.includes(label)),
            ['3', 'Armchair 2', 'Sideboard'],
            page
          )
        }
      } finally {
        await browser.close()
      }
    })
    await t.test(
      'a 3D view is busy from the server on, with a ruler no screen reader reads, until its canvas shows',
      async () => {
        const room = await fetch(`${url}/homes/sample-home/storeys/attic/rooms/study`)
        assert.match(await room.text(), /<div aria-busy="true"[^>]*><svg [^>]*aria-hidden="true"/)
      }
    )
    await t.test('a 3D view is busy while a Piece shows its box in place of its model', async () => {
      const browser = await openChrome({ width: 1280, height: 800 })
      try {
        await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study`)
        // Each value `aria-busy` takes once the Sideboards show, until it goes or 10 s have passed.
        assert.deepEqual(
          await browser.page.evaluate(`new Promise(resolve => {
            const values = []
            setTimeout(() => resolve(values), 10_000)
            new MutationObserver(([{ target }]) => {
              values.push(target.getAttribute('aria-busy'))
              if (values.at(-1) === null) resolve(values)
            }).observe(document, { subtree: true, attributeFilter: ['aria-busy'] })
            document.querySelector('a[href$="furnishing=sideboards"]').click()
          })`),
          ['true', null]
        )
      } finally {
        await browser.close()
      }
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
