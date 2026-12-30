/**
 * Pins what a Room's page shows on the sample Home: where its links lead, its title, what its details list, each Product
 * once with all its Pieces, which labels its Plan shows, and that its 3D view is busy while it loads.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openChrome } from './chrome.ts'
import { planLabelsOf } from './plan-labels.ts'
import { serveHome } from './serve-home.ts'

test('shows a Room of the sample Home', t =>
  serveHome([], async ({ url }) => {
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
