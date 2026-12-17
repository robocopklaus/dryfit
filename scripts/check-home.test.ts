import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { sampleHome } from './sample-home.ts'

/** Writes the Home into a JSON file of its own and returns its path. */
const writeHomeFile = (home: unknown): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'check-home-')), 'home.json')
  writeFileSync(file, JSON.stringify(home))
  return file
}

const checkHome = (...files: string[]) =>
  spawnSync(process.execPath, ['scripts/check-home.ts', ...files], { encoding: 'utf8' })

test('a valid Home passes in silence', () => {
  const { status, stdout, stderr } = checkHome(writeHomeFile(sampleHome))

  assert.equal(status, 0)
  assert.equal(stdout + stderr, '')
})

test('an invalid Home is reported with its file and every issue, and fails', () => {
  const valid = writeHomeFile(sampleHome)
  const invalid = writeHomeFile({ ...sampleHome, name: '' })

  const { status, stderr } = checkHome(valid, invalid)

  assert.equal(status, 1)
  assert.equal(stderr, `${invalid}: name: nameMustContainLetterOrDigit\n`)
})

test('a file that is no JSON is reported, and the files after it are still checked', () => {
  const broken = join(mkdtempSync(join(tmpdir(), 'check-home-')), 'broken.json')
  writeFileSync(broken, '{')
  const invalid = writeHomeFile({ ...sampleHome, name: '' })

  const { status, stderr } = checkHome(broken, invalid)

  assert.equal(status, 1)
  assert.match(stderr, new RegExp(`^${broken}: SyntaxError: .+\n${invalid}: name: nameMustContainLetterOrDigit\n$`))
})

test('a Piece naming no Product of its Home is reported with its path, and fails', () => {
  const invalid = writeHomeFile({
    ...sampleHome,
    products: sampleHome.products?.filter(({ name }) => name !== 'Bench')
  })

  const { status, stderr } = checkHome(invalid)

  assert.equal(status, 1)
  assert.equal(
    stderr,
    `${invalid}: storeys.1.rooms.1.furnishings.0.pieces.0.product: piecesMustReferenceExistingProduct\n`
  )
})
