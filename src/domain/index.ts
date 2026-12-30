export { type Distance, distancesOf } from './distance.ts'
export {
  type Finish,
  finishDescriptionsOf,
  type FinishablePart,
  type FloorFinish,
  type LaidWith,
  partsWithoutFinishOf,
  type WallFinish
} from './finish.ts'
export { type Fixture, isCoveringFloor } from './fixture.ts'
export { floorAreaOf } from './floor-area.ts'
export {
  boxesOf,
  chosenFurnishingOf,
  type Conflict,
  conflictCountOf,
  type Furnishing,
  furnishingSchema,
  type FurnishingProduct,
  numberedPiecesOf,
  type PieceBox,
  productsOf,
  type SavedFurnishing
} from './furnishing.ts'
export { groundOf } from './ground.ts'
export { savedHomeOf } from './saved-home.ts'
export { homeSchema, wholeHomeSchema, type Home, type WholeHome } from './home.ts'
export { slugOf } from './name.ts'
export { leavesFromAbove, type LeafFromAbove, type Opening, type WallOpening } from './opening.ts'
export type { Piece } from './piece.ts'
export { hasUnmeasuredSizeOnPlan, type PlanLength, planLengthsOf } from './plan-length.ts'
export { type PieceClearance, type Product, productSchema, type SavedProduct } from './product.ts'
export { roomSchema, type Room, type RoomGeometry, type SavedRoom } from './room.ts'
export {
  boxesInHome,
  boxesOfChosenFurnishings,
  counterpartOf,
  hasChosenFurnishing,
  storeySchema,
  surfacesInHome,
  type Storey
} from './storey.ts'
export { unbrokenPartsOf } from './stretch.ts'
export { type LaidInPlace, surfacesOf, type Surface } from './surface.ts'
export { hasUnmeasuredPart, isFloorAreaUnmeasured } from './unmeasured.ts'
