import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { KHRTextureBasisu } from '@gltf-transform/extensions'
import type { WholeHome } from '../src/domain/index.ts'
import { boxOfSize, glbOfBoxes } from './glb-of-boxes.ts'
import { newDirectory } from './new-directory.ts'
import { atticBedroom, atticStudy } from './sample-attic.ts'
import { kitchen, livingRoom } from './sample-data.ts'
import { pantry, sideboards, sideTables, stoveShelf } from './sample-furnishings.ts'
import { sampleHome } from './sample-home.ts'
import { sampleHomeWith } from './sample-home-with.ts'

/** Writes the Home into a JSON file of its own, beside the sample Sideboard's model, and returns its path. */
const writeHomeFile = (home: unknown): string => {
  const directory = newDirectory()
  copyFileSync(join(import.meta.dirname, 'sample-sideboard.glb'), join(directory, 'sample-sideboard.glb'))
  const file = join(directory, 'home.json')
  writeFileSync(file, JSON.stringify(home))
  return file
}

/**
 * The sample Home without the Study's Reading corner and Wardrobes, the Bedroom's Tight bedroom and Window seat, the
 * Living room's Summer seating and the Kitchen's Small table and Tight pantry, so all its Pieces fit.
 */
const fittingHome = sampleHomeWith(
  [atticStudy, { furnishings: [sideboards] }],
  [atticBedroom, { furnishings: [sideTables] }],
  [livingRoom, { furnishings: [stoveShelf] }],
  [kitchen, { furnishings: [pantry], chosenFurnishing: pantry.name }]
)

const checkHome = (...files: string[]) =>
  spawnSync(process.execPath, ['scripts/check-home.ts', ...files], { encoding: 'utf8' })

test('a valid Home whose Pieces all fit passes in silence', () => {
  const { status, stdout, stderr } = checkHome(writeHomeFile(fittingHome))

  assert.equal(status, 0)
  assert.equal(stdout + stderr, '')
})

test('a Piece that does not fit is reported as a warning with its path and what it runs into or blocks or its Clearance runs into, and passes', () => {
  const file = writeHomeFile(sampleHome)

  const { status, stdout, stderr } = checkHome(file)

  assert.equal(status, 0)
  assert.equal(stdout, '')
  const tablePieces = `${file}: warning: storeys.1.rooms.0.furnishings.1.pieces`
  const tightPieces = `${file}: warning: storeys.1.rooms.0.furnishings.2.pieces`
  const seating = `${file}: warning: storeys.1.rooms.2.furnishings.1.pieces`
  const pieces = `${file}: warning: storeys.2.rooms.0.furnishings.1.pieces`
  const wardrobePieces = `${file}: warning: storeys.2.rooms.0.furnishings.2.pieces`
  assert.equal(
    stderr,
    [
      `${tablePieces}.0: clearanceBehindReachesOutOfFootprint`,
      `${tablePieces}.0: clearanceBesideReachesOutOfFootprint`,
      `${tightPieces}.0: pieceIsBlockedByPiece: storeys.1.rooms.0.furnishings.2.pieces.1`,
      `${tightPieces}.2: clearanceInFrontReachesOutOfFootprint`,
      `${seating}.0: pieceBlocksOpening: storeys.1.rooms.2.openings.0`,
      `${seating}.1: pieceBlocksOpening: storeys.1.rooms.2.openings.1`,
      `${pieces}.0: pieceReachesAboveCeiling`,
      `${pieces}.1: pieceRunsIntoFixture: storeys.2.rooms.0.fixtures.0`,
      `${pieces}.1: pieceRunsIntoPiece: storeys.2.rooms.0.furnishings.1.pieces.2`,
      `${pieces}.2: pieceRunsIntoPiece: storeys.2.rooms.0.furnishings.1.pieces.1`,
      `${wardrobePieces}.1: pieceReachesAboveCeiling`,
      `${file}: warning: storeys.2.rooms.1.furnishings.1.pieces.2: neitherSideIsFree`,
      `${file}: warning: storeys.2.rooms.1.furnishings.2.pieces.0: pieceBlocksOpening: storeys.2.rooms.1.openings.0`,
      ''
    ].join('\n')
  )
})

test('an invalid Home is reported with its file and every issue, and fails', () => {
  const valid = writeHomeFile(fittingHome)
  const invalid = writeHomeFile({ ...sampleHome, name: '' })

  const { status, stderr } = checkHome(valid, invalid)

  assert.equal(status, 1)
  assert.equal(stderr, `${invalid}: name: nameMustContainLetterOrDigit\n`)
})

test('a file that is no JSON is reported, and the files after it are still checked', () => {
  const broken = join(newDirectory(), 'broken.json')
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

/** The sample Home, all of whose Pieces fit, with the Sideboard's model in the file `sideboard.glb`. */
const sideboardModelHome: WholeHome = {
  ...fittingHome,
  products: fittingHome.products?.map(product =>
    product.name === 'Sideboard' ? { ...product, model: 'sideboard.glb' } : product
  )
}

/** Writes the Home whose Sideboard's model is `sideboard.glb`, holding the bytes unless none are given. */
const writeSideboardModel = (bytes?: Uint8Array): string => {
  const file = writeHomeFile(sideboardModelHome)
  if (bytes) writeFileSync(join(dirname(file), 'sideboard.glb'), bytes)
  return file
}

/** A GLB of one box of the width, height and depth in millimetres. */
const boxModel = (width: number, height: number, depth: number): Promise<Uint8Array> =>
  glbOfBoxes([boxOfSize(width, height, depth)])

test('a missing model is reported with its Product’s path, and fails', () => {
  const file = writeSideboardModel()

  const { status, stderr } = checkHome(file)

  assert.equal(status, 1)
  assert.equal(
    stderr,
    `${file}: products.0.model: Error: ENOENT: no such file or directory, open '${join(dirname(file), 'sideboard.glb')}'\n`
  )
})

test('a model that is no GLB is reported with its Product’s path, and fails', () => {
  const file = writeSideboardModel(new TextEncoder().encode('{"asset":{"version":"2.0"}}'))

  const { status, stderr } = checkHome(file)

  assert.equal(status, 1)
  assert.equal(stderr, `${file}: products.0.model: Error: Invalid glTF 2.0 binary.\n`)
})

test('a model in metres where millimetres were meant is reported with its Product’s path and size, and fails', async () => {
  const file = writeSideboardModel(await boxModel(1.2, 0.74, 0.42))

  const { status, stderr } = checkHome(file)

  assert.equal(status, 1)
  assert.equal(
    stderr,
    `${file}: products.0.model: The model measures 1.2 × 0.74 × 0.42 mm (width × height × depth), more than 10 mm off its Product’s 1200 × 740 × 420 mm\n`
  )
})

test('a model 11 mm off its Product in one dimension fails, one 9 mm off passes', async () => {
  const wide = writeSideboardModel(await boxModel(1211, 740, 420))
  const narrow = writeSideboardModel(await boxModel(1191, 740, 420))

  const { status, stderr } = checkHome(wide, narrow)

  assert.equal(status, 1)
  assert.equal(
    stderr,
    `${wide}: products.0.model: The model measures 1211 × 740 × 420 mm (width × height × depth), more than 10 mm off its Product’s 1200 × 740 × 420 mm\n`
  )
})

/**
 * A GLB of one box of the Product's size whose texture needs KTX2, as `KHR_texture_basisu` requires. Its image holds no
 * KTX2 data: reading stops at the extension.
 */
const ktx2Model = async (): Promise<Uint8Array> => {
  const io = new NodeIO().registerExtensions([KHRTextureBasisu])
  const document = await io.readBinary(await boxModel(1200, 740, 420))
  document.createExtension(KHRTextureBasisu).setRequired(true)
  const texture = document.createTexture().setImage(new Uint8Array(1)).setMimeType('image/ktx2')
  for (const material of document.getRoot().listMaterials()) material.setBaseColorTexture(texture)
  return io.writeBinary(document)
}

test('a model whose textures need KTX2, which the Room’s page cannot load, is reported with its Product’s path, and fails', async () => {
  const file = writeSideboardModel(await ktx2Model())

  const { status, stderr } = checkHome(file)

  assert.equal(status, 1)
  assert.equal(stderr, `${file}: products.0.model: Error: Missing required extension, "KHR_texture_basisu".\n`)
})
