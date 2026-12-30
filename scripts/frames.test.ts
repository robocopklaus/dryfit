/** Pins what `saveFrames` saves of a page that moves. */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { openChrome } from './chrome.ts'
import { saveFrames } from './frames.ts'
import { newDirectory } from './new-directory.ts'
import { servePage } from './serve-page.ts'

test('saves a page at each time of its animations and all of them on a sheet, one that has ended by then included', () =>
  servePage(
    // Grows from 0 to 100 px in a minute, once, and then is as wide as at the start.
    `<!doctype html><title>Growing</title><style>
      @keyframes grow { from { width: 0 } to { width: 100px } }
      body { margin: 0 } div { width: 0; height: 100px; background: #000; animation: grow 60s linear }
    </style><div></div>`,
    async url => {
      const directory = newDirectory()
      const browser = await openChrome({ width: 200, height: 100, hasScripts: false })
      try {
        await browser.open(url)
        await saveFrames(browser, directory, [15_000, 70_000, 45_000])
        assert.equal(await browser.page.evaluate(`document.querySelector('div').offsetWidth`), 75)
      } finally {
        await browser.close()
      }
      const names = ['15000ms.png', '45000ms.png', '70000ms.png']
      assert.deepEqual(readdirSync(directory).toSorted(), [...names, 'sheets'])
      assert.deepEqual(readdirSync(join(directory, 'sheets')), ['sheet-1.png'])
      assert.equal(new Set(names.map(name => readFileSync(join(directory, name), 'base64'))).size, 3)
    }
  ))
