import type { Furnishing, Piece, Product, Room } from '../src/domain/index.ts'
import { randomFrom } from './generate-rooms.ts'

/** A Furnishing generated for a Room, and the Products its Pieces name. */
export interface FurnishingWithProducts {
  furnishing: Furnishing
  products: Product[]
}

const random = randomFrom(2)
const integer = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))

/**
 * Four Pieces of three generated Products, at random places in the Room, so that some reach out of it or above its
 * Ceiling, run into its Fixtures or each other, block its Openings or lack their Clearance. The first Product may stand
 * in the Clearance of others, the second needs one in front, behind and at both its sides, and the third, cut to the
 * Ceiling, one in front and at either side. About one in ten names no Product or no edge, and gets no box. Called for
 * the same Rooms in the same order, it gives the same ones every run.
 */
export const furnishingFor = ({ footprint }: Room): FurnishingWithProducts => {
  const products = [1, 2, 3].map((n): Product => ({
    name: `Product ${n}`,
    width: integer(300, 2500),
    depth: integer(300, 1200),
    height: integer(400, 3000),
    ...(n === 1 && { canStandInClearance: true }),
    ...(n === 2 && { clearance: { front: 600, back: 300, sides: 200 } }),
    ...(n === 3 && { clearance: { front: 600, eitherSide: 600 } }),
    isCutToCeiling: n === 3
  }))
  const pieces = Array.from({ length: 4 }, (): Piece => {
    const lack = random()
    return {
      product: lack < 0.05 ? 'No product' : `Product ${integer(1, 3)}`,
      edge: lack >= 0.05 && lack < 0.1 ? footprint.length : integer(0, footprint.length - 1),
      offset: integer(0, 5000),
      distance: integer(0, 2000),
      turn: random() < 0.5 ? 0 : integer(0, 359),
      elevation: random() < 0.8 ? 0 : integer(0, 2500)
    }
  })
  return { furnishing: { name: 'Generated', pieces }, products }
}
