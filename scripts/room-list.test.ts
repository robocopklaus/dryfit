/**
 * Pins the list of Rooms beside a Home and a Storey: what each line says of its Room and where it leads, that a page
 * without Rooms has no details, and that the details stay closed from page to page.
 */
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { WholeHome } from '../src/domain/index.ts'
import { type Browser, openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { kitchenDiner } from './sample-data.ts'
import { serveHome } from './serve-home.ts'

/** Writes a Home of that Name into a file of its own, with a Storey that has no Rooms among its Storeys. */
const homeFile = (name: string, ...storeys: WholeHome['storeys']): string => {
  const file = join(newDirectory(), 'home.json')
  writeFileSync(file, JSON.stringify({ name, storeys: [{ name: 'Cellar', elevation: -2400, rooms: [] }, ...storeys] }))
  return file
}

/** The Name above each Storey's Rooms, and of each Room's line where it leads and its texts, as a person sees them. */
const listIn = (browser: Browser): Promise<unknown> =>
  browser.page.evaluate(`[...document.querySelectorAll('[data-side=right] nav :is(p, a)')].map(part => part.matches('p')
    ? part.textContent
    : [part.getAttribute('href'), ...[...part.querySelectorAll('span:not(.sr-only)')].filter(text => text.childElementCount === 0).map(text => text.textContent)]
  )`)

const canalHouse = homeFile('Canal house', { name: 'Ground floor', elevation: 0, rooms: [kitchenDiner] })

test('lists where each Room stands beside its Storey and its Home', t =>
  serveHome(['--beside', canalHouse, '--beside', homeFile('Empty house')], async ({ url }) => {
    const storeys = '/homes/sample-home/storeys'
    const nothingFinished = 'No finish: Floor, Walls, Ceiling'
    const kitchenDinerTexts = ['Kitchen-diner', 'Still open', '≈ Unmeasured', nothingFinished]
    await t.test(
      'each line says where its Room stands and links to it, from a Plan to its Plan, the same shown empty',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
        try {
          for (const search of ['', '?empty=true']) {
            await browser.open(`${url}/homes/sample-home${search}`)
            assert.deepEqual(await listIn(browser), [
              'Attic',
              [`${storeys}/attic/rooms/bedroom`, 'Bedroom', 'Still open', nothingFinished],
              [`${storeys}/attic/rooms/study?furnishing=sideboards`, 'Study', 'Sideboards', 'Fits'],
              'Ground floor',
              [`${storeys}/ground-floor/rooms/balcony?furnishing=bench`, 'Balcony', 'Bench', 'Fits', nothingFinished],
              [
                `${storeys}/ground-floor/rooms/kitchen?furnishing=small-table`,
                'Kitchen',
                'Small table',
                '2',
                'No finish: Walls, Ceiling'
              ],
              [`${storeys}/ground-floor/rooms/kitchen-diner`, ...kitchenDinerTexts],
              [
                `${storeys}/ground-floor/rooms/living-room`,
                'Living room',
                'Still open',
                '≈ Unmeasured',
                nothingFinished
              ],
              'Cellar',
              [`${storeys}/cellar/rooms/storage-room`, 'Storage room', 'Still open', nothingFinished]
            ])
          }
          for (const search of ['?view=plan', '?view=plan&empty=true']) {
            await browser.open(`${url}${storeys}/attic${search}`)
            assert.deepEqual(await listIn(browser), [
              [`${storeys}/attic/rooms/bedroom?view=plan`, 'Bedroom', 'Still open', nothingFinished],
              [`${storeys}/attic/rooms/study?view=plan&furnishing=sideboards`, 'Study', 'Sideboards', 'Fits']
            ])
          }
        } finally {
          await browser.close()
        }
      }
    )
    await t.test('a Storey without Rooms is left out, and a page without any has no details', async () => {
      const browser = await openChrome({ width: 1280, height: 800, hasScripts: false })
      try {
        await browser.open(`${url}/homes/canal-house`)
        assert.deepEqual(await listIn(browser), [
          'Ground floor',
          ['/homes/canal-house/storeys/ground-floor/rooms/kitchen-diner', ...kitchenDinerTexts]
        ])
        for (const [path, name] of [
          ['/homes/canal-house/storeys/cellar', 'Cellar'],
          ['/homes/empty-house', 'Empty house']
        ]) {
          await browser.open(`${url}${path}`)
          // Neither the sidebar nor its trigger; the heading, as the not-found page has none of them either.
          assert.deepEqual(
            await browser.page.evaluate(
              `[document.querySelector('h1').textContent, document.querySelectorAll('[data-side=right]').length]`
            ),
            [name, 0]
          )
        }
      } finally {
        await browser.close()
      }
    })
    await t.test(
      'a line opens its Room, and details closed there stay closed on the Home, on a Storey and once loaded anew',
      async () => {
        const browser = await openChrome({ width: 1280, height: 800 })
        const state = (): Promise<unknown> =>
          browser.page.evaluate(
            `[location.pathname, document.querySelector('[data-slot=sidebar][data-side=right]').dataset.state]`
          )
        try {
          await browser.open(`${url}${storeys}/attic`)
          assert.deepEqual(await state(), [`${storeys}/attic`, 'expanded'])
          // The line's texts together, unlike the left sidebar's link to the Study.
          await browser.click('Study Sideboards Fits')
          assert.deepEqual(await state(), [`${storeys}/attic/rooms/study`, 'expanded'])
          await browser.click('Toggle details')
          await browser.click('Overview')
          assert.deepEqual(await state(), ['/homes/sample-home', 'collapsed'])
          await browser.click('Attic')
          assert.deepEqual(await state(), [`${storeys}/attic`, 'collapsed'])
          await browser.open(`${url}${storeys}/attic`)
          assert.deepEqual(await state(), [`${storeys}/attic`, 'collapsed'])
        } finally {
          await browser.close()
        }
      }
    )
  }))
