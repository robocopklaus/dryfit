/** Pins how `compareImages` sorts the images of two screenshot runs. */
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { compareImages } from './compare-images.ts'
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
