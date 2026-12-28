import type { SavedProduct } from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

/** A Piece's number, counted from 1 among its Furnishing's, from its index. */
export const pieceNumberOf = (piece: number): string => new Intl.NumberFormat(getLocale()).format(piece + 1)

/** A Piece by its Product's Name and its number, from its index. */
export const numberedPieceOf = (product: string, piece: number): string =>
  m.numberedPiece({ product, number: pieceNumberOf(piece) })

/** The Product's width, depth and height in millimetres. */
export const productSizeOf = ({ width, depth, height }: SavedProduct): string => {
  // Without a separator in a number of four digits, as a size in millimetres is written.
  const numberFormat = new Intl.NumberFormat(getLocale(), { useGrouping: 'min2' })
  return m.productSize({
    width: numberFormat.format(width),
    depth: numberFormat.format(depth),
    height: numberFormat.format(height)
  })
}
