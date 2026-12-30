/** Pins how `compareImages` sorts the images of two screenshot runs, `groupByArea` those that differ, and what is drawn of them. */
import assert from 'node:assert/strict'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { type Browser, openChrome } from './chrome.ts'
import { compareImages, composeImages, drawSheets, groupByArea, printComparison } from './compare-images.ts'
import { newDirectory } from './new-directory.ts'

/** Writes each file, by its name, with its content into a new directory. */
const directoryWith = (files: Record<string, string>): string => {
  const directory = newDirectory()
  for (const [file, content] of Object.entries(files)) writeFileSync(join(directory, file), content)
  return directory
}

test('compares only the images of two runs, by their bytes, and lists those only one run has', () => {
  const old = directoryWith({
    'b.png': 'same',
    'a.png': 'same',
    'changed.png': 'before',
    'gone.png': 'gone',
    'vite.log': 'before'
  })
  const current = directoryWith({
    'a.png': 'same',
    'b.png': 'same',
    'changed.png': 'after',
    'new.png': 'new',
    'vite.log': 'after',
    'notes.txt': 'new'
  })
  assert.deepEqual(compareImages(old, current), {
    identical: ['a.png', 'b.png'],
    different: ['changed.png'],
    new: ['new.png'],
    gone: ['gone.png']
  })
})

test('compares only the images whose name contains one of the parts asked for', () => {
  const old = directoryWith({
    'attic-plan.png': 'same',
    'study.png': 'before',
    'study-narrow.png': 'gone',
    'homes.png': ''
  })
  const current = directoryWith({ 'attic-plan.png': 'same', 'study.png': 'after', 'bedroom.png': 'new' })
  assert.deepEqual(compareImages(old, current, ['study', '-plan']), {
    identical: ['attic-plan.png'],
    different: ['study.png'],
    new: [],
    gone: ['study-narrow.png']
  })
  assert.throws(() => compareImages(old, current, ['png']), /No image's name contains any of png/)
})

let browser: Browser
before(async () => {
  browser = await openChrome({ width: 200, height: 100 })
})
after(() => browser.close())

/** A red box in an image: its left, top, width and height in pixels. */
type Box = [number, number, number, number]

/** Saves each image, by its name, into a new directory: 200 × 100 px of white with its red box. */
const directoryWithBoxes = async (boxes: Record<string, Box>): Promise<string> => {
  const directory = newDirectory()
  for (const [name, [left, top, width, height]] of Object.entries(boxes)) {
    await browser.page.evaluate(
      `void (document.body.innerHTML = '<div style="position: fixed; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px; background: red"></div>')`
    )
    await browser.screenshot(join(directory, name))
  }
  return directory
}

const boxAt = (left: number): Box => [left, 20, 30, 40]

test('groups the images that differ by the area they differ in', async () => {
  const old = await directoryWithBoxes({ 'a.png': boxAt(10), 'b.png': boxAt(10), 'c.png': boxAt(10) })
  const current = await directoryWithBoxes({ 'a.png': boxAt(15), 'b.png': boxAt(100), 'c.png': boxAt(15) })
  assert.deepEqual(
    [...(await groupByArea(old, current, ['a.png', 'b.png', 'c.png']))],
    [
      ['35 × 40 px at 10, 20', ['a.png', 'c.png']],
      ['120 × 40 px at 10, 20', ['b.png']]
    ]
  )
})

test('composes each image before and after side by side, in a directory it empties first', async () => {
  const old = await directoryWithBoxes({ 'a.png': boxAt(10) })
  const current = await directoryWithBoxes({ 'a.png': boxAt(15) })
  const [unchanged, changed] = [newDirectory(), newDirectory()]
  writeFileSync(join(changed, 'earlier.png'), '')
  await composeImages(old, old, ['a.png'], unchanged)
  await composeImages(old, current, ['a.png'], changed)
  assert.deepEqual(readdirSync(changed), ['a.png'])
  // The image after alone differs: it stands below a caption 32 px high, 10 px beside the one before.
  assert.deepEqual([...(await groupByArea(unchanged, changed, ['a.png'])).keys()], ['35 × 40 px at 220, 52'])
})

test('draws as many images onto a sheet as fit it whole, and the others onto the next', async () => {
  const names = ['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png', 'g.png']
  const white = Object.fromEntries(names.map((name): [string, Box] => [name, [0, 0, 0, 0]]))
  const [allWhite, lastOfFirstRed] = [newDirectory(), newDirectory()]
  await drawSheets(await directoryWithBoxes(white), names, allWhite)
  await drawSheets(await directoryWithBoxes({ ...white, 'f.png': [0, 0, 200, 100] }), names, lastOfFirstRed)
  const { identical, different } = compareImages(allWhite, lastOfFirstRed)
  assert.deepEqual([identical, different], [['sheet-2.png'], ['sheet-1.png']])
  // An image is drawn 330 px high, so two stand side by side, in three rows.
  assert.deepEqual([...(await groupByArea(allWhite, lastOfFirstRed, different)).keys()], ['660 × 330 px at 668, 784'])
})

test('prints how many sheets there are to read, and each Plan among the images that differ or are new', async t => {
  const old = await directoryWithBoxes({
    'attic-plan.png': boxAt(10),
    'study.png': boxAt(10),
    'study-plan.png': boxAt(10)
  })
  const current = await directoryWithBoxes({
    'attic-plan.png': boxAt(10),
    'study.png': boxAt(15),
    'study-plan.png': boxAt(15),
    'cellar-plan.png': boxAt(10),
    ...Object.fromEntries([1, 2, 3, 4].map((number): [string, Box] => [`cellar-${number}.png`, boxAt(10)]))
  })
  // A run saves the labels of each Plan beside its image, but none for the Study's, which lost them all.
  for (const [run, plan] of [
    [old, 'attic-plan'],
    [current, 'attic-plan'],
    [old, 'study-plan'],
    [current, 'cellar-plan']
  ] as const)
    writeFileSync(join(run, `${plan}.labels.json`), '["3.20"]')
  const log = t.mock.method(console, 'log', () => undefined)
  await printComparison(old, current)
  assert.deepEqual(
    log.mock.calls.slice(-2).map(({ arguments: [line] }) => String(line)),
    [
      `2 sheets of the 7 images that differ or are new: ${join(current, 'sheets')}`,
      '2 of these images show a Plan: cellar-plan.png, study-plan.png'
    ]
  )
})

test('draws an image too wide for a sheet at that height across the whole of one', async () => {
  const [white, red] = [newDirectory(), newDirectory()]
  for (const [directory, colour] of [
    [white, 'white'],
    [red, 'red']
  ] as const) {
    const images = newDirectory()
    await browser.page.evaluate(
      `void (document.body.innerHTML = '<div style="position: fixed; inset: 0; background: ${colour}"></div>')`
    )
    await browser.screenshot(join(images, 'strip.png'), { x: 0, y: 0, width: 200, height: 10, scale: 4 })
    await drawSheets(images, ['strip.png'], directory)
  }
  assert.deepEqual(readdirSync(red), ['sheet-1.png'])
  // In the middle of the 330 px below its caption, 36 px high.
  assert.deepEqual([...(await groupByArea(white, red, ['sheet-1.png'])).keys()], ['1600 × 80 px at 0, 161'])
})
