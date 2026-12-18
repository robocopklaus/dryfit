export { type Fixture, fixtureEdgesShowingLength, isCoveringFloor } from './fixture.ts'
export { floorAreaOf } from './floor-area.ts'
export {
  boxesOf,
  type Conflict,
  conflictsOf,
  type Furnishing,
  furnishingSchema,
  type FurnishingProduct,
  type Piece,
  type PieceBox,
  type Product,
  productSchema,
  productsOf,
  type SavedFurnishing,
  type SavedProduct
} from './furnishing.ts'
export { groundOf } from './ground.ts'
export { homeSchema, wholeHomeSchema, type Home, type WholeHome } from './home.ts'
export { slugOf } from './name.ts'
export { leavesFromAbove, type LeafFromAbove, type Opening, type WallOpening } from './opening.ts'
export { roomSchema, type Room, type RoomGeometry, type SavedRoom } from './room.ts'
export {
  type BoxesWithConflicts,
  boxesOfFirstFurnishings,
  counterpartOf,
  hasFurnishing,
  type OpeningInWall,
  storeySchema,
  surfacesInHome,
  type Storey
} from './storey.ts'
export { stretchesOf } from './stretch.ts'
export { surfacesOf, type Surface } from './surfaces.ts'
export { unmeasuredSizesOf, type UnmeasuredSizes } from './unmeasured.ts'
