import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sampleHome } from '../../scripts/sample-home.ts'
import { readingCorner, sampleProducts, sideboards } from '../../scripts/sample-furnishings.ts'
import { type Furnishing, furnishingSchema, type Product, type WholeHome, wholeHomeSchema } from './index.ts'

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

const [cellar, groundFloor, attic] = sampleHome.storeys
assert.ok(cellar && groundFloor && attic)
const [study, bedroom] = attic.rooms
assert.ok(study && bedroom)

/** The sample Home with the Study holding these Furnishings, and the Home these Products. */
const withStudyFurnishings = (furnishings: Furnishing[], products: Product[] = sampleProducts): WholeHome => ({
  ...sampleHome,
  products,
  storeys: [cellar, groundFloor, { ...attic, rooms: [{ ...study, furnishings }, bedroom] }]
})

/** The Study's Sideboards with their Piece's fields changed as given. */
const withSideboard = (changes: object): Furnishing[] => [
  { ...sideboards, pieces: sideboards.pieces.map(piece => ({ ...piece, ...changes })) }
]

const sideboardPath = ['storeys', 2, 'rooms', 0, 'furnishings', 0, 'pieces', 0]

test('the sample Home is accepted with its Products and Furnishings, and stays valid without either', () => {
  const unfurnished = {
    name: sampleHome.name,
    groundLevel: sampleHome.groundLevel,
    storeys: sampleHome.storeys.map(storey => ({
      ...storey,
      rooms: storey.rooms.map(({ furnishings: _furnishings, ...room }) => room)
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
    path: ['products', 6, 'name'],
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

/** The issue of an Attic Room whose Name is a number. */
const nameIssue = (room: number): Issue => ({
  path: ['storeys', 2, 'rooms', room, 'name'],
  code: 'invalid_type',
  message: 'Invalid input: expected string, received number'
})

test('a Piece naming no Product is reported along with a shape issue of another Room, but not of its own', () => {
  const home = withStudyFurnishings(withSideboard({ product: 'Dresser' }))
  const [, , withDresser] = home.storeys
  assert.ok(withDresser)
  const withBedroomUnnamed = { ...withDresser, rooms: [withDresser.rooms[0], { ...bedroom, name: 5 }] }
  const withStudyUnnamed = { ...withDresser, rooms: [{ ...withDresser.rooms[0], name: 5 }, bedroom] }

  rejectsWith({ ...home, storeys: [cellar, groundFloor, withBedroomUnnamed] }, nameIssue(1), {
    path: [...sideboardPath, 'product'],
    code: 'custom',
    message: 'piecesMustReferenceExistingProduct'
  })
  rejectsWith({ ...home, storeys: [cellar, groundFloor, withStudyUnnamed] }, nameIssue(0))
})
