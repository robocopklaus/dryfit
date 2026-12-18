/** Pins how `compareImages` sorts the images of two screenshot runs. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { compareImages } from './compare-images.ts'

/** Writes each file, by its name, with its content into a new directory under `root`. */
const directoryWith = (root: string, name: string, files: Record<string, string>): string => {
  const directory = join(root, name)
  mkdirSync(directory)
  for (const [file, content] of Object.entries(files)) writeFileSync(join(directory, file), content)
  return directory
}

test('compares only the images of two runs, by their bytes, and lists those only one run has', () => {
  const root = mkdtempSync(join(tmpdir(), 'compare-images-'))
  try {
    const before = directoryWith(root, 'before', {
      'b.png': 'same',
      'a.png': 'same',
      'changed.png': 'before',
      'gone.png': 'gone',
      'vite.log': 'before'
    })
    const after = directoryWith(root, 'after', {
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
  } finally {
    rmSync(root, { recursive: true })
  }
})
