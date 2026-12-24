import type { Furnishing, Product } from '../src/domain/index.ts'

/**
 * The Products of the sample Home, the Sideboard with an invented Brand, so no real one appears in tests or screenshots,
 * and with its model, which `sample-sideboard-model.ts` writes beside this file: the sample Home is no file, so the
 * scripts resolve its models' paths against this directory.
 */
export const sampleProducts: Product[] = [
  {
    name: 'Sideboard',
    brand: 'Northwood',
    width: 1200,
    depth: 420,
    height: 740,
    colour: '#8a5a3c',
    model: 'sample-sideboard.glb'
  },
  { name: 'Armchair', width: 800, depth: 800, height: 1000 },
  { name: 'Side table', width: 450, depth: 450, height: 550 },
  { name: 'Tall cabinet', width: 600, depth: 600, height: 2000, clearance: { front: 600 } },
  { name: 'Shelf', width: 800, depth: 250, height: 300 },
  { name: 'Bench', width: 1500, depth: 500, height: 450 },
  { name: 'Wardrobe', width: 1400, depth: 600, height: 2000, isCutToCeiling: true },
  { name: 'Bed', width: 1200, depth: 2000, height: 500, clearance: { eitherSide: 600 } },
  { name: 'Nightstand', width: 400, depth: 400, height: 500, canStandInClearance: true },
  { name: 'Dining table', width: 1200, depth: 800, height: 750, clearance: { front: 700, back: 700, sides: 600 } },
  { name: 'Chair', width: 450, depth: 500, height: 900, canStandInClearance: true }
]

/** As large as the Tall cabinet, without a Clearance: no Product of the sample Home, for tests of a Piece's own box. */
export const cabinet: Product = { name: 'Cabinet', width: 600, depth: 600, height: 2000 }

/** In the Study, the Sideboard standing against the 800 mm knee wall, under the slope rising 1 mm per mm away from it. */
export const sideboards: Furnishing = {
  name: 'Sideboards',
  pieces: [{ product: 'Sideboard', edge: 0, offset: 600, distance: 0, turn: 0, elevation: 0 }]
}

/**
 * In the Study, the Sideboard hanging 200 mm above the Floor against the knee wall, so it reaches 140 mm above the
 * Ceiling at the Wall; the Armchair, its centre at (2500, 1600), turned so it overlaps the column; and the Side table
 * overlapping the Armchair's corner pointing west.
 */
export const readingCorner: Furnishing = {
  name: 'Reading corner',
  pieces: [
    { product: 'Sideboard', edge: 0, offset: 600, distance: 0, turn: 0, elevation: 200 },
    { product: 'Armchair', edge: 0, offset: 2100, distance: 1200, turn: 45, elevation: 0 },
    { product: 'Side table', edge: 0, offset: 1600, distance: 1400, turn: 0, elevation: 0 }
  ]
}

/**
 * In the Study, the Wardrobe twice, cut to the Ceiling: against the gable Wall beside its Window, where the slope rises
 * from 800 to 2200 along its width, so its top slopes and then runs level at 2000, and against the north knee wall, where
 * the slope rises from 800 at its back to 1400 at its front, so it never reaches its height.
 */
export const wardrobes: Furnishing = {
  name: 'Wardrobes',
  pieces: [
    { product: 'Wardrobe', edge: 1, offset: 0, distance: 0, turn: 0, elevation: 0 },
    { product: 'Wardrobe', edge: 2, offset: 1000, distance: 0, turn: 0, elevation: 0 }
  ]
}

/**
 * In the Bedroom, two Side tables against the 1000 mm knee wall along its south edge, from x 4600 to 5050 and from
 * x 6550 to 7000, under the slope rising 1 mm per mm away from it, and the Shelf standing against its west Wall, its
 * middle at the middle of the Stretch beside the Window: so shallow that its Name would lie on a length inside the Room.
 */
export const sideTables: Furnishing = {
  name: 'Side tables',
  pieces: [
    { product: 'Side table', edge: 0, offset: 400, distance: 0, turn: 0, elevation: 0 },
    { product: 'Side table', edge: 0, offset: 2350, distance: 0, turn: 0, elevation: 0 },
    { product: 'Shelf', edge: 3, offset: 300, distance: 0, turn: 0, elevation: 0 }
  ]
}

/**
 * In the Bedroom, in front of the Window that swings in in its gable Wall, the Armchair from y 1000 to 1800, rising above
 * the Window's sill at 800, and the Side table from y 500 to 950, standing below it.
 */
export const windowSeat: Furnishing = {
  name: 'Window seat',
  pieces: [
    { product: 'Armchair', edge: 1, offset: 1000, distance: 0, turn: 0, elevation: 0 },
    { product: 'Side table', edge: 1, offset: 500, distance: 0, turn: 0, elevation: 0 }
  ]
}

/** In the Kitchen, the Tall cabinet from x 7400 to 8000, beneath the Beam whose lower edge is 2200. */
export const pantry: Furnishing = {
  name: 'Pantry',
  pieces: [{ product: 'Tall cabinet', edge: 0, offset: 1400, distance: 0, turn: 0, elevation: 0 }]
}

/**
 * In the Kitchen, the Tall cabinet with the Side table 300 mm in front of it, and once more, its front 400 mm away from
 * the Wall it faces.
 */
export const tightPantry: Furnishing = {
  name: 'Tight pantry',
  pieces: [
    { product: 'Tall cabinet', edge: 0, offset: 1400, distance: 0, turn: 0, elevation: 0 },
    { product: 'Side table', edge: 0, offset: 1475, distance: 900, turn: 0, elevation: 0 },
    { product: 'Tall cabinet', edge: 0, offset: 200, distance: 400, turn: 180, elevation: 0 }
  ]
}

/**
 * In the Bedroom, two Beds, their backs against the east gable Wall, one in each corner and 1200 mm apart: the first with
 * the Nightstand at its free side, the second with the Side table in the way at its own.
 */
export const tightBedroom: Furnishing = {
  name: 'Tight bedroom',
  pieces: [
    { product: 'Bed', edge: 1, offset: 0, distance: 0, turn: 0, elevation: 0 },
    { product: 'Nightstand', edge: 1, offset: 1200, distance: 0, turn: 0, elevation: 0 },
    { product: 'Bed', edge: 1, offset: 2400, distance: 0, turn: 0, elevation: 0 },
    { product: 'Side table', edge: 1, offset: 1900, distance: 500, turn: 0, elevation: 0 }
  ]
}

/**
 * In the Kitchen, the Dining table 400 mm away from the south Wall behind it and 300 mm from the west Wall beside it,
 * with the Chair in front of it, facing it.
 */
export const smallTable: Furnishing = {
  name: 'Small table',
  pieces: [
    { product: 'Dining table', edge: 0, offset: 300, distance: 400, turn: 0, elevation: 0 },
    { product: 'Chair', edge: 0, offset: 675, distance: 1250, turn: 180, elevation: 0 }
  ]
}

/**
 * In the Living room, the Shelf with its back against the chimney's north side, hanging above the tiled stove, whose
 * upper edge is 1200, with its underside at 1400.
 */
export const stoveShelf: Furnishing = {
  name: 'Stove shelf',
  pieces: [{ product: 'Shelf', edge: 0, offset: 1850, distance: 2400, turn: 0, elevation: 1400 }]
}

/**
 * In the Living room, the Armchair standing in the swing of the Door to the Balcony, beyond the 600 mm in front of it,
 * and the Side table in front of the Door with two Leaves, clear of their swing.
 */
export const summerSeating: Furnishing = {
  name: 'Summer seating',
  pieces: [
    { product: 'Armchair', edge: 0, offset: 3700, distance: 650, turn: 0, elevation: 0 },
    { product: 'Side table', edge: 4, offset: 1250, distance: 450, turn: 0, elevation: 0 }
  ]
}

/** On the Balcony, the Bench against the Railing of its south Open edge, under open sky. */
export const bench: Furnishing = {
  name: 'Bench',
  pieces: [{ product: 'Bench', edge: 0, offset: 750, distance: 0, turn: 0, elevation: 0 }]
}
