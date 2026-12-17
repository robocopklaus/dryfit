import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { sideboards } from './sample-furnishings.ts'
import { sampleHome } from './sample-home.ts'

/** Writes the Home into a JSON file of its own and returns its path. */
const writeHomeFile = (home: unknown): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'check-home-')), 'home.json')
  writeFileSync(file, JSON.stringify(home))
  return file
}

const [cellar, groundFloor, attic] = sampleHome.storeys
assert.ok(cellar && groundFloor && attic)
const [study, ...otherRooms] = attic.rooms
assert.ok(study)
/** The sample Home without the Study's Reading corner, so all its Pieces fit. */
const fitting = {
  ...sampleHome,
  storeys: [cellar, groundFloor, { ...attic, rooms: [{ ...study, furnishings: [sideboards] }, ...otherRooms] }]
}

const checkHome = (...files: string[]) =>
  spawnSync(process.execPath, ['scripts/check-home.ts', ...files], { encoding: 'utf8' })

test('a valid Home whose Pieces all fit passes in silence', () => {
  const { status, stdout, stderr } = checkHome(writeHomeFile(fitting))

  assert.equal(status, 0)
  assert.equal(stdout + stderr, '')
})

test('a Piece that does not fit is reported as a warning with its path, and passes', () => {
  const file = writeHomeFile(sampleHome)

  const { status, stdout, stderr } = checkHome(file)

  assert.equal(status, 0)
  assert.equal(stdout, '')
  assert.equal(stderr, `${file}: warning: storeys.2.rooms.0.furnishings.1.pieces.0: pieceReachesAboveCeiling\n`)
})

test('an invalid Home is reported with its file and every issue, and fails', () => {
  const valid = writeHomeFile(fitting)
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
