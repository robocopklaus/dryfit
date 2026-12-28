/**
 * Pins what picking a Piece from a Room's details does to its page, on the Home in `extreme-home.json`: its Names are
 * long, one Product has many Pieces there and its Beam is Unmeasured, which the sample Home has none of.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openChrome } from './chrome.ts'
import { planLabelsOf } from './plan-labels.ts'
import { serveHome } from './serve-home.ts'

const larder = 'Larder with drawers, shelves and a very long Name'

test('picks a Piece of the extreme Home from the details', t =>
  serveHome(['--file', 'scripts/extreme-home.json'], async ({ url }) => {
    const plan = `${url}/homes/extreme-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=full-kitchen`
    // At 390 px the hint fills up a line below the Plan, which the legend beside it would break; at 320 px it has one alone.
    for (const width of [390, 320])
      await t.test(
        `on a phone’s screen ${width} px wide that closes them and leaves the Plan where it lies, even as a Distance of the Piece brings the legend`,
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
            for (const [link, piece] of [
              [larder, '9'],
              ['Chair 2', '2'],
              [`Chair runs into ${larder} 9`, '1']
            ] as const) {
              await browser.click('Toggle details')
              await browser.click(link)
              assert.deepEqual(await state(), [piece, false], link)
              assert.deepEqual(await planBox(), before, link)
              assert.equal((await planLabelsOf(browser)).includes('≈ Unmeasured'), piece === '9', link)
            }
          } finally {
            await browser.close()
          }
        }
      )
    await t.test(
      'on a phone’s screen the line below the view keeps its number where it cuts its Name off',
      async () => {
        const browser = await openChrome({ width: 390, height: 844 })
        try {
          await browser.open(`${plan}&piece=9`)
          assert.deepEqual(
            await browser.evaluate(`(() => {
            const line = [...document.querySelectorAll('button[aria-haspopup=dialog]')].find(button => button.checkVisibility())
            const parts = [...line.querySelectorAll('span')].filter(part => part.childElementCount === 0)
            return parts.slice(0, 2).map(part => [part.textContent, part.scrollWidth > part.clientWidth])
          })()`),
            [
              [larder, true],
              [' 9', false]
            ]
          )
        } finally {
          await browser.close()
        }
      }
    )
    await t.test('the numbers of a Product’s many Pieces leave the Products as wide as the sidebar', async () => {
      const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
      try {
        await browser.open(plan)
        assert.deepEqual(
          await browser.evaluate(`(() => {
            const table = document.querySelector('[data-side=right] table')
            return [table.querySelectorAll('a').length, table.parentElement.scrollWidth - table.parentElement.clientWidth]
          })()`),
          [9, 0]
        )
      } finally {
        await browser.close()
      }
    })
  }))
