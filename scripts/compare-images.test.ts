/** Pins how `compareImages` sorts the images of two screenshot runs, and `groupByArea` those that differ. */
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { openChrome } from './chrome.ts'
import { compareImages, groupByArea } from './compare-images.ts'
import { newDirectory } from './new-directory.ts'

/** Writes each file, by its name, with its content into a new directory. */
const directoryWith = (files: Record<string, string>): string => {
  const directory = newDirectory()
  for (const [file, content] of Object.entries(files)) writeFileSync(join(directory, file), content)
  return directory
}

test('compares only the images of two runs, by their bytes, and lists those only one run has', () => {
  const before = directoryWith({
    'b.png': 'same',
    'a.png': 'same',
    'changed.png': 'before',
    'gone.png': 'gone',
    'vite.log': 'before'
  })
  const after = directoryWith({
    'a.png': 'same',
    'b.png': 'same',
    'changed.png': 'after',
    'new.png': 'new',
    'vite.log': 'after',
    'notes.txt': 'new'
  })
  assert.deepEqual(compareImages(before, after), {
    identical: ['a.png', 'b.png'],
    different: ['changed.png'],
    new: ['new.png'],
    gone: ['gone.png']
  })
})

test('groups the images that differ by the area they differ in', async () => {
  const before = newDirectory()
  const after = newDirectory()
  const browser = await openChrome({ width: 200, height: 100 })
  const saveBoxAt = async (left: number, file: string) => {
    await browser.evaluate(
      `void (document.body.innerHTML = '<div style="position: fixed; left: ${left}px; top: 20px; width: 30px; height: 40px; background: red"></div>')`
    )
    await browser.screenshot(file)
  }
  try {
    for (const name of ['a.png', 'b.png', 'c.png']) await saveBoxAt(10, join(before, name))
    for (const name of ['a.png', 'c.png']) await saveBoxAt(15, join(after, name))
    await saveBoxAt(100, join(after, 'b.png'))
  } finally {
    await browser.close()
  }
  assert.deepEqual(
    [...(await groupByArea(before, after, ['a.png', 'b.png', 'c.png']))],
    [
      ['35 × 40 px at 10, 20', ['a.png', 'c.png']],
      ['120 × 40 px at 10, 20', ['b.png']]
    ]
  )
})
