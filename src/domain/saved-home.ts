import type { SavedFurnishing } from './furnishing.ts'
import type { Home, WholeHome } from './home.ts'
import { byName, type Named, slugOf } from './name.ts'
import type { SavedProduct } from './product.ts'
import type { SavedRoom } from './room.ts'
import type { Storey } from './storey.ts'

interface WithSlug {
  slug: string
}

const withSlug = <TNamed extends Named>(named: TNamed): TNamed & WithSlug => ({ ...named, slug: slugOf(named.name) })

/**
 * The Home as the pages show it: each part with its slug, its Storeys by elevation, all else by Name, and each Product
 * with whether it has a model in place of the model's path.
 */
export const savedHomeOf = ({ products = [], storeys, ...home }: WholeHome): Home => ({
  ...withSlug(home),
  products: products
    .map(({ model, ...product }): SavedProduct => ({ ...withSlug(product), hasModel: model !== undefined }))
    .toSorted(byName),
  storeys: storeys
    .map(({ rooms, ...storey }): Storey => ({
      ...withSlug(storey),
      rooms: rooms
        .map(({ furnishings = [], ...room }): SavedRoom => ({
          ...withSlug(room),
          furnishings: furnishings.map((furnishing): SavedFurnishing => withSlug(furnishing)).toSorted(byName)
        }))
        .toSorted(byName)
    }))
    .toSorted((a, b) => a.elevation - b.elevation)
})
