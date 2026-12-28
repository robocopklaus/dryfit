import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { sampleHome } from '../../../scripts/sample-home.ts'
import { sampleHomeWith } from '../../../scripts/sample-home-with.ts'
import {
  readingCorner,
  sampleProducts,
  sideboards,
  sideTables,
  tightPantry
} from '../../../scripts/sample-furnishings.ts'
import {
  type Furnishing,
  furnishingSchema,
  type Product,
  productsOf,
  type WholeHome,
  wholeHomeSchema
} from '../index.ts'

interface Issue {
  path: PropertyKey[]
  code: string
  message: string
}

/** Asserts the whole Home is rejected with exactly these issues, so a custom issue tells apart from Zod's own. */
const rejectsWith = (home: unknown, ...issues: Issue[]): void => {
  const { error } = wholeHomeSchema.safeParse(home)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, code, message }) => ({ path, code, message })),
    issues
  )
}

/** The sample Home with the Study holding these Furnishings, and the Home these Products. */
const withStudyFurnishings = (furnishings: Furnishing[], products: Product[] = sampleProducts): WholeHome => ({
  ...sampleHomeWith([atticStudy, { furnishings }]),
  products
})

/** The Study's Sideboards with their Piece's fields changed as given. */
const withSideboard = (changes: object): Furnishing[] => [
  { ...sideboards, pieces: sideboards.pieces.map(piece => ({ ...piece, ...changes })) }
]

const sideboardPath = ['storeys', 2, 'rooms', 0, 'furnishings', 0, 'pieces', 0]

test('the sample Home is accepted with its Products, one with a Brand, and Furnishings, and stays valid without either', () => {
  const unfurnished = {
    name: sampleHome.name,
    groundLevel: sampleHome.groundLevel,
    storeys: sampleHome.storeys.map(storey => ({
      ...storey,
      rooms: storey.rooms.map(({ furnishings: _furnishings, chosenFurnishing: _chosenFurnishing, ...room }) => room)
    }))
  }

  assert.deepEqual(wholeHomeSchema.parse(sampleHome), sampleHome)
  assert.deepEqual(wholeHomeSchema.parse(unfurnished), unfurnished)
})

test('a Piece left at the edge, unturned and on the Floor needs only its Product, edge and offset', () => {
  const { pieces } = furnishingSchema.parse({
    name: 'Sideboards',
    pieces: [{ product: 'Sideboard', edge: 0, offset: 600 }]
  })

  assert.deepEqual(pieces, [{ product: 'Sideboard', edge: 0, offset: 600, distance: 0, turn: 0, elevation: 0 }])
})

test('a Piece naming no Product of its Home is rejected on its Product', () => {
  rejectsWith(withStudyFurnishings(withSideboard({ product: 'Dresser' })), {
    path: [...sideboardPath, 'product'],
    code: 'custom',
    message: 'piecesMustReferenceExistingProduct'
  })
})

test("a Piece set out from an edge one past its Footprint's last edge is rejected on its edge", () => {
  rejectsWith(withStudyFurnishings(withSideboard({ edge: 4 })), {
    path: [...sideboardPath, 'edge'],
    code: 'custom',
    message: 'piecesMustReferenceExistingEdge'
  })
})

test('a Product whose Name another Product of its Home holds, but for case, is rejected', () => {
  const [sideboard] = sampleProducts
  assert.ok(sideboard)

  rejectsWith(withStudyFurnishings([sideboards], [...sampleProducts, { ...sideboard, name: 'SIDEBOARD' }]), {
    path: ['products', sampleProducts.length, 'name'],
    code: 'custom',
    message: 'nameMustBeUnique'
  })
})

test('a Furnishing whose Name another Furnishing of its Room holds, but for case, is rejected', () => {
  rejectsWith(withStudyFurnishings([sideboards, { ...readingCorner, name: 'SIDEBOARDS' }]), {
    path: ['storeys', 2, 'rooms', 0, 'furnishings', 1, 'name'],
    code: 'custom',
    message: 'nameMustBeUnique'
  })
})

test('an id is rejected at the Product, the Furnishing or the Room that has one, as only what is saved has an id', () => {
  const id = randomUUID()
  const [product, ...products] = sampleProducts
  assert.ok(product)
  const issue = { code: 'unrecognized_keys', message: 'Unrecognized key: "id"' }
  const roomPath = ['storeys', 2, 'rooms', 0]

  rejectsWith(
    {
      ...sampleHomeWith([atticStudy, { id, furnishings: [{ ...sideboards, id }] }]),
      products: [{ ...product, id }, ...products]
    },
    { path: ['products', 0], ...issue },
    { path: [...roomPath, 'furnishings', 0], ...issue },
    { path: roomPath, ...issue }
  )
})

test('a negative offset, distance or elevation of a Piece is rejected with Zod’s own code', () => {
  for (const field of ['offset', 'distance', 'elevation'])
    rejectsWith(withStudyFurnishings(withSideboard({ [field]: -1 })), {
      path: [...sideboardPath, field],
      code: 'too_small',
      message: 'Too small: expected number to be >=0'
    })
})

test('a Product of width 0 is rejected with Zod’s own code', () => {
  rejectsWith(
    withStudyFurnishings(
      [sideboards],
      sampleProducts.map(product => ({ ...product, width: 0 }))
    ),
    ...sampleProducts.map((_, i) => ({
      path: ['products', i, 'width'],
      code: 'too_small',
      message: 'Too small: expected number to be >0'
    }))
  )
})

test('a depth of a Clearance of 0, below it or no whole number is rejected with Zod’s own code, wherever it lies', () => {
  const rejected = [
    { depth: 0, code: 'too_small', message: 'Too small: expected number to be >0' },
    { depth: -600, code: 'too_small', message: 'Too small: expected number to be >0' },
    { depth: 600.5, code: 'invalid_type', message: 'Invalid input: expected int, received number' }
  ]
  for (const place of ['front', 'back', 'sides', 'eitherSide'])
    for (const { depth, ...issue } of rejected)
      rejectsWith(
        withStudyFurnishings(
          [sideboards],
          sampleProducts.map(product => ({ ...product, clearance: { [place]: depth } }))
        ),
        ...sampleProducts.map((_, i) => ({ path: ['products', i, 'clearance', place], ...issue }))
      )
})

test('a Clearance given as one number, without saying where it lies, is rejected with Zod’s own code', () => {
  const products = sampleProducts.map(product => ({ ...product, clearance: 600 }))

  rejectsWith(
    { ...sampleHome, products },
    ...products.map((_, i) => ({
      path: ['products', i, 'clearance'],
      code: 'invalid_type',
      message: 'Invalid input: expected object, received number'
    }))
  )
})

test('a colour other than #rrggbb is rejected with Zod’s own code and a message key', () => {
  rejectsWith(
    withStudyFurnishings(
      [sideboards],
      sampleProducts.map(product => ({ ...product, colour: 'brown' }))
    ),
    ...sampleProducts.map((_, i) => ({
      path: ['products', i, 'colour'],
      code: 'invalid_format',
      message: 'colourMustBeHexTriplet'
    }))
  )
})

test('a Brand without a letter or digit is rejected with Zod’s own code and a message key', () => {
  rejectsWith(
    withStudyFurnishings(
      [sideboards],
      sampleProducts.map(product => ({ ...product, brand: ' – ' }))
    ),
    ...sampleProducts.map((_, i) => ({
      path: ['products', i, 'brand'],
      code: 'invalid_format',
      message: 'brandMustContainLetterOrDigit'
    }))
  )
})

/** The sample Product with the Name. */
const sampleProduct = (name: string): Product => {
  const product = sampleProducts.find(other => other.name === name)
  assert.ok(product)
  return product
}

test("a Furnishing's Products are listed in the order they first appear among its Pieces, each once", () => {
  assert.deepEqual(productsOf(readingCorner, sampleProducts), [
    { product: sampleProduct('Sideboard'), pieces: [0] },
    { product: sampleProduct('Armchair'), pieces: [1] },
    { product: sampleProduct('Side table'), pieces: [2] }
  ])
})

test('a Product that several Pieces of a Furnishing are is listed once, with each of them, also where another lies between', () => {
  assert.deepEqual(productsOf(sideTables, sampleProducts), [
    { product: sampleProduct('Side table'), pieces: [0, 1] },
    { product: sampleProduct('Shelf'), pieces: [2] }
  ])
  assert.deepEqual(productsOf(tightPantry, sampleProducts), [
    { product: sampleProduct('Tall cabinet'), pieces: [0, 2] },
    { product: sampleProduct('Side table'), pieces: [1] }
  ])
})

test('a Piece naming its Product in another case counts for that Product', () => {
  const pieces = readingCorner.pieces.map(piece => ({ ...piece, product: piece.product.toUpperCase() }))

  assert.deepEqual(
    productsOf({ ...readingCorner, pieces }, sampleProducts).map(({ product }) => product.name),
    ['Sideboard', 'Armchair', 'Side table']
  )
})

/** The issue of an Attic Room whose Name is a number. */
const nameIssue = (room: number): Issue => ({
  path: ['storeys', 2, 'rooms', room, 'name'],
  code: 'invalid_type',
  message: 'Invalid input: expected string, received number'
})

test('a Piece naming no Product is reported along with a shape issue of another Room, but not of its own', () => {
  const furnishings = withSideboard({ product: 'Dresser' })

  rejectsWith(sampleHomeWith([atticStudy, { furnishings }], [atticBedroom, { name: 5 }]), nameIssue(1), {
    path: [...sideboardPath, 'product'],
    code: 'custom',
    message: 'piecesMustReferenceExistingProduct'
  })
  rejectsWith(sampleHomeWith([atticStudy, { furnishings, name: 5 }]), nameIssue(0))
})
