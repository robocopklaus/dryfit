/**
 * Pins what picking a Piece from a Room's details does to its page, and that the Room's row in the left sidebar shows its
 * long Name whole, on the Home in `extreme-home.json`: each of its Names is long but the Chair's, of which its one
 * Furnishing has eight Pieces, and its Beam, which the last Piece has a Distance to, is Unmeasured. The sample Home has
 * none of these. The Furnishing is its Room's Chosen one, so the list of Rooms shows its long Name too.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Browser, openChrome } from './chrome.ts'
import { planLabelsOf } from './plan-labels.ts'
import { rowHeightsOf } from './row-heights.ts'
import { serveHome } from './serve-home.ts'

const larder = 'Larder with drawers, shelves and a very long Name'

/** The texts at the start of the line below the view, each with whether its end is cut off. */
const lineBelow = (browser: Browser): Promise<unknown> =>
  browser.evaluate(`(() => {
    const line = [...document.querySelectorAll('button[aria-haspopup=dialog]')].find(button => button.checkVisibility())
    const parts = [...line.querySelectorAll('span')].filter(part => part.childElementCount === 0)
    return parts.slice(0, 2).map(part => [part.textContent, part.scrollWidth > part.clientWidth])
  })()`)

test('picks a Piece of the extreme Home from the details', t =>
  serveHome(['--file', 'scripts/extreme-home.json'], async ({ url }) => {
    const room = `${url}/homes/extreme-home-with-a-very-long-name/storeys/ground-floor-with-a-very-long-name/rooms/kitchen-with-a-dining-corner-and-a-very-long-name`
    const plan = `${room}?view=plan&furnishing=full-kitchen-with-a-very-long-name`
    // At 390 px the hint fills up a line below the Plan, which the legend beside it would break; at 320 px it has one alone.
    for (const width of [390, 320])
      await t.test(
        `on a phone’s screen ${width} px wide that closes them, names the Piece below the view, its number whole beside a Name cut off, and leaves the Plan where it lies, even as a Distance brings the legend`,
        async () => {
          const browser = await openChrome({ width, height: 844 })
          const planBox = (): Promise<unknown> =>
            browser.evaluate(`document.querySelector('main svg[role=img]').getBoundingClientRect().toJSON()`)
          /** The Piece the URL names, and whether the details are open. */
          const state = (): Promise<unknown> =>
            browser.evaluate(
              `[new URLSearchParams(location.search).get('piece'), document.querySelector('[role=dialog]') !== null]`
            )
          try {
            await browser.open(plan)
            const before = await planBox()
            for (const [link, name, piece] of [
              [larder, larder, '9'],
              ['Chair 2', 'Chair', '2'],
              [`Chair runs into ${larder} 9`, 'Chair', '1']
            ] as const) {
              await browser.click('Toggle details')
              await browser.click(link)
              assert.deepEqual(await state(), [piece, false], link)
              assert.deepEqual(
                await lineBelow(browser),
                [
                  [name, name === larder],
                  [` ${piece}`, false]
                ],
                link
              )
              assert.deepEqual(await planBox(), before, link)
              assert.equal((await planLabelsOf(browser)).includes('≈ Unmeasured'), piece === '9', link)
            }
          } finally {
            await browser.close()
          }
        }
      )
    await t.test(
      'each Product is listed once, the numbers of its many Pieces leaving the list as wide as the sidebar',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
        try {
          await browser.open(plan)
          assert.deepEqual(
            await browser.evaluate(`(() => {
            const table = document.querySelector('[data-side=right] table')
            const links = [...table.querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('a')].map(link => link.textContent))
            return [links, table.parentElement.scrollWidth - table.parentElement.clientWidth]
          })()`),
            [[['1', '2', '3', '4', '5', '6', '7', '8'], [larder]], 0]
          )
        } finally {
          await browser.close()
        }
      }
    )
    await t.test('the yellow of a Product whose one Piece is picked is a single box around its Name', async () => {
      const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
      try {
        await browser.open(`${plan}&piece=9`)
        assert.deepEqual(
          await browser.evaluate(`(link => [link.textContent, link.getClientRects().length])(
            document.querySelector('[data-side=right] table a[aria-current=true]')
          )`),
          [larder, 1]
        )
      } finally {
        await browser.close()
      }
    })
    await t.test('the Room’s row in the left sidebar is as high as its Name of two lines', async () => {
      const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
      try {
        await browser.open(plan)
        const { shown, needed } = await rowHeightsOf(browser, 'Kitchen with a dining corner and a very long Name')
        assert.equal(shown, needed)
        // A Room's row with a Name of one line is 28 px high; this Home has none to compare with.
        assert.ok(shown > 28, `${shown} px, as high as a Name of one line`)
      } finally {
        await browser.close()
      }
    })
  }))
