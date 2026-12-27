/**
 * Pins what `pnpm screenshot <dir> --serve` serves, that `openChrome` drives its pages, and that it drops its database
 * once stopped. Split from `screenshot.test.ts`, so that the two, both among the slowest test files, run at the same time.
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { assertDropped } from './assert-dropped.ts'
import { openChrome } from './chrome.ts'
import { newDirectory } from './new-directory.ts'
import { planLabelsOf } from './plan-labels.ts'

test('serves the sample Home from a database of its own until stopped, then drops the database', async t => {
  const directory = newDirectory()
  const server = spawn(process.execPath, ['scripts/screenshot.ts', directory, '--serve'], {
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const exited = once(server, 'exit')
  try {
    const lines: string[] = []
    for await (const line of createInterface({ input: server.stdout })) {
      lines.push(line)
      if (line.startsWith('Stop it with')) break
    }
    const [url] = lines
    assert.ok(url && /^http:\/\/localhost:\d+$/.test(url), lines.join('\n'))
    assert.equal(lines.at(-1), `Stop it with \`kill ${server.pid}\`, which drops its database.`)
    assert.ok(lines.includes(`${url}/homes/sample-home/storeys/attic/rooms/study Study`), lines.join('\n'))
    const start = await fetch(url)
    assert.equal(start.status, 200)
    // The run's database holds only the sample Home, so the start page lists it alone.
    const homes = [...(await start.text()).matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><\/li>/g)]
    assert.deepEqual(
      homes.map(([, href, name]) => [href, name]),
      [['/homes/sample-home', 'Sample home']]
    )
    await t.test('a page it serves takes a click in Chrome once opened, after another page', async () => {
      const browser = await openChrome({ width: 390, height: 844 })
      try {
        await browser.open(`${url}/homes/sample-home`)
        await browser.open(`${url}/homes/sample-home/storeys/attic/rooms/study?furnishing=reading-corner`)
        await browser.click('Toggle details')
        assert.deepEqual(
          await browser.evaluate(`[
            [...document.querySelectorAll('[role=dialog] h2')].map(heading => heading.textContent),
            document.getAnimations().filter(animation => animation.playState === 'running').length
          ]`),
          [['Details'], 0]
        )
      } finally {
        await browser.close()
      }
    })
    await t.test('a Plan’s labels are those that fit, with the line below it, and a 3D view has none', async () => {
      const bedroom = `${url}/homes/sample-home/storeys/attic/rooms/bedroom`
      const lengths = ['0.40', '0.80', '1.00', '1.40', '1.40', '11.5 m²', '2.20', '3.20', '3.20', '3.60', '3.60']
      const below = 'Pick a piece to see its distances'
      const labels = {
        // On a phone's screen a Side table is too narrow for its Name.
        1280: [...lengths, below, 'Shelf', 'Side table', 'Side table'],
        390: [...lengths, below, 'Shelf']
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
          await browser.evaluate(`new Promise(resolve => {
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
  } finally {
    server.kill()
    const [code] = await exited
    assert.equal(code, 0)
  }
  await assertDropped(server.pid)
})

test('--serve takes none of the options that pick which pages to screenshot and how', () => {
  for (const option of [
    ['--only', 'homes'],
    ['--path', '/'],
    ['--clip', '0,0,1,1'],
    ['--narrow'],
    ['--dark'],
    ['--locale', 'de']
  ]) {
    const { status, stderr } = spawnSync(process.execPath, ['scripts/screenshot.ts', 'unused', '--serve', ...option], {
      encoding: 'utf8',
      // A run that took the option would serve until stopped.
      timeout: 30_000
    })
    assert.equal(status, 1, option.join(' '))
    assert.match(stderr, new RegExp(`Error: --serve takes no ${option[0]}:`))
  }
})
