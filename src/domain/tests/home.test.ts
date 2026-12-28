import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { sampleHome } from '../../../scripts/sample-home.ts'
import { sampleHomeWith } from '../../../scripts/sample-home-with.ts'
import { atticStudy } from '../../../scripts/sample-attic.ts'
import { clockwiseFootprint, coveredBalcony, kitchen, kitchenDiner } from '../../../scripts/sample-data.ts'
import { pantry } from '../../../scripts/sample-furnishings.ts'
import { type WholeHome, wholeHomeSchema } from '../index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the whole Home is rejected with exactly these issues. */
const rejectsWith = (home: unknown, ...issues: Issue[]): void => {
  const { error } = wholeHomeSchema.safeParse(home)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

test('a Room whose Name another Room of its Storey holds is rejected', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [
        { name: 'Ground floor', elevation: 0, rooms: [kitchen, coveredBalcony, { ...kitchenDiner, name: 'KITCHEN!' }] }
      ]
    },
    { path: ['storeys', 0, 'rooms', 2, 'name'], message: 'nameMustBeUnique' }
  )
})

test('Rooms of different Storeys may share a Name', () => {
  const home = {
    name: 'Villa',
    storeys: [
      { name: 'Ground floor', elevation: 0, rooms: [kitchen] },
      { name: 'Attic', elevation: 2800, rooms: [atticStudy, kitchen] }
    ]
  }

  assert.deepEqual(wholeHomeSchema.parse(home), home)
})

test('a Storey whose Name another Storey of its Home holds is rejected', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [
        { name: 'Ground floor', elevation: 0, rooms: [] },
        { name: 'ground-floor', elevation: 2800, rooms: [] }
      ]
    },
    { path: ['storeys', 1, 'name'], message: 'nameMustBeUnique' }
  )
})

/** The clockwise Footprint has an issue of its own, so it is not checked against the other Room's lying on it. */
test('a whole Home reports every issue of its Rooms with its path, along with every Name its Rooms share', () => {
  rejectsWith(
    {
      name: 'Villa',
      storeys: [{ name: 'Ground floor', elevation: 0, rooms: [{ ...kitchen, footprint: clockwiseFootprint }, kitchen] }]
    },
    { path: ['storeys', 0, 'rooms', 0, 'footprint'], message: 'footprintMustBeCounterclockwise' },
    { path: ['storeys', 0, 'rooms', 1, 'name'], message: 'nameMustBeUnique' }
  )
})

/** The sample Home with its Kitchen-diner, the last Room of the ground floor, moved `dy` millimetres north, south where negative. */
const withKitchenDinerMoved = (dy: number): WholeHome =>
  sampleHomeWith([
    kitchenDiner,
    {
      footprint: kitchenDiner.footprint.map(([x, y]) => [x, y + dy]),
      ceiling: kitchenDiner.ceiling.map(face => face.map(([x, y, height]) => [x, y + dy, height]))
    }
  ])

test('a Room overlapping another Room of its Storey by more than the Tolerance is rejected on its Footprint', () => {
  rejectsWith(withKitchenDinerMoved(-6), {
    path: ['storeys', 1, 'rooms', 3, 'footprint'],
    message: 'footprintsMustNotOverlap'
  })
})

test('Rooms of a Storey may overlap within the Tolerance, and lie apart', () => {
  for (const dy of [-4, 300]) assert.ok(wholeHomeSchema.safeParse(withKitchenDinerMoved(dy)).success, `moved ${dy} mm`)
})

test('the sample Home is accepted', () => {
  assert.ok(wholeHomeSchema.safeParse(sampleHome).success)
})

test('a Home without a Name or Storeys is rejected with both issues', () => {
  rejectsWith(
    {},
    { path: ['name'], message: 'Invalid input: expected string, received undefined' },
    { path: ['storeys'], message: 'Invalid input: expected array, received undefined' }
  )
})

test('a Piece naming no Product is rejected while its Room has an unknown key (#315)', () => {
  const pieces = pantry.pieces.map((piece, j) => (j === 0 ? { ...piece, product: 'Dresser' } : piece))

  rejectsWith(
    sampleHomeWith([kitchen, { extra: 1, furnishings: [{ ...pantry, pieces }], chosenFurnishing: undefined }]),
    { path: ['storeys', 1, 'rooms', 0], message: 'Unrecognized key: "extra"' },
    {
      path: ['storeys', 1, 'rooms', 0, 'furnishings', 0, 'pieces', 0, 'product'],
      message: 'piecesMustReferenceExistingProduct'
    }
  )
})

test('a Room with a shape issue is still rejected for a Name another Room of its Storey holds (#328)', () => {
  const [[, y], ...rest] = coveredBalcony.footprint

  rejectsWith(
    sampleHomeWith([coveredBalcony, { name: 'Kitchen', footprint: [[0.5, y], ...rest] }]),
    { path: ['storeys', 1, 'rooms', 1, 'footprint', 0, 0], message: 'Invalid input: expected int, received number' },
    { path: ['storeys', 1, 'rooms', 1, 'name'], message: 'nameMustBeUnique' }
  )
})

test('a Room with a shape issue outside its Footprint is still rejected for overlapping another Room (#328)', () => {
  const copy = { ...kitchenDiner, name: 'Copy', fixtures: [{ kind: 'nope' }] }

  rejectsWith(
    {
      ...sampleHome,
      storeys: sampleHome.storeys.map((storey, k) => (k === 1 ? { ...storey, rooms: [...storey.rooms, copy] } : storey))
    },
    {
      path: ['storeys', 1, 'rooms', 4, 'fixtures', 0, 'kind'],
      message: "Invalid discriminator value. Expected 'chimney' | 'column' | 'stair' | 'beam' | 'plinth'"
    },
    { path: ['storeys', 1, 'rooms', 4, 'footprint'], message: 'footprintsMustNotOverlap' }
  )
})

test('a Storey without Rooms is rejected with that issue', () => {
  rejectsWith(
    { name: 'Test home', storeys: [{ name: 'Ground floor', elevation: 0 }] },
    { path: ['storeys', 0, 'rooms'], message: 'Invalid input: expected array, received undefined' }
  )
})

interface ValueAtPath {
  path: PropertyKey[]
  value: unknown
}

/** `value` and every value inside it, each with its path. */
const valuesIn = (value: unknown, path: PropertyKey[] = []): ValueAtPath[] => [
  { path, value },
  ...(typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, child]: [string, unknown]) =>
        valuesIn(child, [...path, Array.isArray(value) ? Number(key) : key])
      )
    : [])
]

/** `value` with the value at `path` replaced by `by`, or taken out of its list or item where `by` is undefined. */
const replaced = (value: unknown, [key, ...rest]: PropertyKey[], by: unknown): unknown => {
  if (key === undefined) return by
  if (Array.isArray(value))
    return value
      .map((item: unknown, i) => (i === key ? replaced(item, rest, by) : item))
      .filter(item => item !== undefined)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .map(([name, child]: [string, unknown]) => [name, name === key ? replaced(child, rest, by) : child])
      .filter(([, child]) => child !== undefined)
  )
}

const kindOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)

test('a value of another kind anywhere in a Home is reported at its path with its own code', () => {
  const unreported = valuesIn(sampleHome).flatMap(({ path, value }) =>
    [null, 5, 'x', [], {}]
      .filter(by => kindOf(by) !== kindOf(value))
      .filter(
        by =>
          !wholeHomeSchema
            .safeParse(replaced(sampleHome, path, by))
            .error?.issues.some(issue => issue.code !== 'custom' && isDeepStrictEqual(issue.path, path))
      )
      .map(by => `${path.join('.')} := ${JSON.stringify(by)}`)
  )

  assert.deepEqual(unreported, [])
})

/**
 * A missing value is reported inside the item that held it, not only inside its list: a criterion reports a Footprint
 * one corner short on the Room's Edges and Ceiling. A missing Opening between two Rooms is reported on its counterpart in
 * the other Room instead, and a missing Stair, or the Room it lies in, on its counterpart on the other Storey.
 */
test('a Home missing any value reports an issue inside the item that held it, unless the value is optional', () => {
  const missing = valuesIn(sampleHome).map(({ path }) => ({
    path,
    error: wholeHomeSchema.safeParse(replaced(sampleHome, path, undefined)).error
  }))
  const unreported = missing.filter(({ path, error }) => {
    const item = path.slice(
      0,
      path.findLastIndex(key => typeof key === 'string')
    )
    const isOpening = path.at(-2) === 'openings'
    const isFixtureOrRoom = path.at(-2) === 'fixtures' || path.at(-2) === 'rooms'
    const storey = path.slice(0, 2)
    return (
      error !== undefined &&
      !error.issues.some(
        issue =>
          isDeepStrictEqual(issue.path.slice(0, item.length), item) ||
          (isOpening &&
            issue.message === 'openingsMustAppearInBothRooms' &&
            isDeepStrictEqual(issue.path.slice(0, 2), storey)) ||
          (isFixtureOrRoom && issue.message === 'stairsMustAppearOnBothStoreys' && issue.path[1] !== path[1])
      )
    )
  })
  const optional = missing.flatMap(({ path, error }) => {
    const key = path.at(-1)
    return error === undefined && typeof key === 'string' ? [key] : []
  })

  assert.deepEqual(
    unreported.map(({ path }) => path.join('.')),
    []
  )
  assert.deepEqual([...new Set(optional)].toSorted(), [
    'back',
    'brand',
    'canStandInClearance',
    'ceilingFinish',
    'chosenFurnishing',
    'clearance',
    'colour',
    'description',
    'distance',
    'eitherSide',
    'elevation',
    'farHeight',
    'finish',
    'floorFinish',
    'front',
    'furnishings',
    'groundLevel',
    'isCutToCeiling',
    'isFootprintMeasured',
    'isMeasured',
    'laidWith',
    'model',
    'railing',
    'sides',
    'swing',
    'turn',
    'wallFinish'
  ])
})

test('a Home may stand on a Ground level, in whole millimetres', () => {
  const home = { name: 'Villa', groundLevel: -300, storeys: [] }

  assert.deepEqual(wholeHomeSchema.parse(home), home)
})

test('a Ground level a 32-bit integer cannot hold is rejected', () => {
  rejectsWith(
    { name: 'Villa', groundLevel: 2 ** 31, storeys: [] },
    { path: ['groundLevel'], message: 'Too big: expected number to be <=2147483647' }
  )
})
