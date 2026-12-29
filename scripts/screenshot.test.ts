/** Pins what `pnpm screenshot <dir>` saves, and that it drops its database once done. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { assertDropped } from './assert-dropped.ts'
import { newDirectory } from './new-directory.ts'

/** A file that holds the Home. */
const fileOf = (home: unknown): string => {
  const file = join(newDirectory(), 'home.json')
  writeFileSync(file, JSON.stringify(home))
  return file
}

test('screenshots a page asked for, narrow with its details closed and open, beside its HTML, then ends and drops the database', async () => {
  const directory = newDirectory()
  // A run that something keeps from ending would never return. The limit is longer than the run's own, so one that fails says why.
  const { pid, status, stdout, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', directory, '--only', 'study-with-sideboards-piece-1', '--narrow'],
    { encoding: 'utf8', timeout: 150_000 }
  )
  assert.equal(status, 0, stderr)
  const sizes = [
    ['study-with-sideboards-piece-1.png', 1280, 800],
    ['study-with-sideboards-piece-1-narrow.png', 390, 844],
    ['study-with-sideboards-piece-1-narrow-details.png', 390, 844]
  ] as const
  const images = sizes.map(([name]) => name)
  assert.equal(stdout, images.map(name => `${join(directory, name)}\n`).join(''))
  assert.deepEqual(
    images.map(name => {
      const png = readFileSync(join(directory, name))
      return [name, png.readUInt32BE(16), png.readUInt32BE(20)]
    }),
    sizes
  )
  const [closed, open] = images.slice(1).map(name => readFileSync(join(directory, name)))
  assert.notDeepEqual(open, closed)
  assert.deepEqual(
    readdirSync(directory).toSorted(),
    [...images, 'study-with-sideboards-piece-1.html', 'vite.log'].toSorted()
  )
  await assertDropped(pid)
})

test('screenshots the page at a path alone, and a part of it magnified', async () => {
  const directory = newDirectory()
  // The Armchair, no Furnishing's last Piece, so no page `pnpm seed` prints shows it picked.
  const path = '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=reading-corner&piece=2'
  const { pid, status, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', directory, '--path', path, '--clip', '700,400,120,60'],
    { encoding: 'utf8', timeout: 150_000 }
  )
  assert.equal(status, 0, stderr)
  const name = 'homes-sample-home-storeys-attic-rooms-study-view-plan-furnishing-reading-corner-piece-2'
  assert.deepEqual(
    readdirSync(directory).toSorted(),
    [`${name}-clip.png`, `${name}.html`, `${name}.labels.json`, `${name}.png`, 'vite.log'].toSorted()
  )
  const clip = readFileSync(join(directory, `${name}-clip.png`))
  assert.deepEqual([clip.readUInt32BE(16), clip.readUInt32BE(20)], [480, 240])
  await assertDropped(pid)
})

test('a path that leads to another page fails, as its image would show that one', () => {
  const path = '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=reading-corner&piece=9'
  const { status, stderr } = spawnSync(process.execPath, ['scripts/screenshot.ts', newDirectory(), '--path', path], {
    encoding: 'utf8',
    timeout: 150_000
  })
  assert.equal(status, 1)
  assert.match(stderr, /Error: .*piece=9 leads to .*furnishing=reading-corner$/m)
})

test('a path without a page fails at once, though a page may take a minute to come up', () => {
  const { status, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', newDirectory(), '--path', '/homes/no-such-home'],
    { encoding: 'utf8', timeout: 45_000 }
  )
  assert.equal(status, 1)
  assert.match(stderr, /Error: .*\/homes\/no-such-home answers 404/)
})

test('the start page, whose path names nothing, is saved in the directory as by a run of every page', async () => {
  const directory = join(newDirectory(), 'run')
  const { status, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', directory, '--path', '/', '--beside', fileOf({ name: 'Canal house', storeys: [] })],
    { encoding: 'utf8', timeout: 150_000 }
  )
  assert.equal(status, 0, stderr)
  assert.deepEqual(readdirSync(directory).toSorted(), ['homes.html', 'homes.png', 'vite.log'])
})

test('a Home beside of the same Name leaves one Home, so the start page leads to it and the run fails', () => {
  const beside = fileOf({ name: 'Sample home', storeys: [] })
  const { status, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', newDirectory(), '--only', 'homes', '--beside', beside],
    { encoding: 'utf8', timeout: 150_000 }
  )
  assert.equal(status, 1)
  assert.match(stderr, /Error: .*:\d+\/ leads to .*\/homes\/sample-home$/m)
})

test('the start page lists the Homes beside the one shown, which add no images', async () => {
  const directory = newDirectory()
  const beside = ['Harbour flat', 'Canal house'].flatMap(name => ['--beside', fileOf({ name, storeys: [] })])
  const { pid, status, stderr } = spawnSync(
    process.execPath,
    // A page of the Harbour flat would be saved too.
    ['scripts/screenshot.ts', directory, '--only', 'homes,harbour-flat', ...beside],
    { encoding: 'utf8', timeout: 150_000 }
  )
  assert.equal(status, 0, stderr)
  const names = readFileSync(join(directory, 'homes.html'), 'utf8').matchAll(/<li><a href="[^"]+">([^<]+)<\/a><\/li>/g)
  assert.deepEqual(
    [...names].map(([, name]) => name),
    ['Canal house', 'Harbour flat', 'Sample home']
  )
  assert.deepEqual(readdirSync(directory).toSorted(), ['homes.html', 'homes.png', 'vite.log'])
  await assertDropped(pid)
})

test('an invalid Home beside ends the run with its issues before the server starts, and drops the database', async () => {
  const directory = newDirectory()
  const { pid, status, stderr } = spawnSync(
    process.execPath,
    ['scripts/screenshot.ts', directory, '--beside', fileOf({ name: '–', storeys: [] })],
    { encoding: 'utf8', timeout: 60_000 }
  )
  assert.equal(status, 1)
  assert.match(stderr, /nameMustContainLetterOrDigit\n\s*→ at name/)
  assert.deepEqual(readdirSync(directory), [])
  await assertDropped(pid)
})

test('options that contradict each other fail before a run starts', () => {
  for (const [options, message] of [
    [['--path', '/', '--only', 'homes'], '--path takes no --only'],
    [['--compare', 'before', '--path', '/'], '--compare takes no --path'],
    [['--compare', 'before', '--beside', 'home.json'], '--compare takes no --beside'],
    [['--compare', 'before', '--narrow'], '--compare takes no --narrow'],
    [['--path', '/'], 'The start page needs --beside'],
    [['--only', 'attic,homes'], 'The start page needs --beside'],
    [['--narrow', '--clip', '700,400,120,60'], '--clip reaches past the 390 × 844 px of the narrow screen']
  ] as const) {
    const { status, stderr } = spawnSync(process.execPath, ['scripts/screenshot.ts', newDirectory(), ...options], {
      encoding: 'utf8',
      timeout: 30_000
    })
    assert.equal(status, 1, options.join(' '))
    assert.ok(stderr.includes(`Error: ${message}`), stderr)
  }
})
