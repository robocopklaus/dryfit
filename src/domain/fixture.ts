import { z } from 'zod'
import { hasEnclosedArea, hasNoThickOverlapEitherWay } from '../lib/geometry/index.ts'
import { type Corner, footprintCorner } from './footprint.ts'
import { length, tolerance } from './tolerance.ts'

/**
 * A Fixture blocks its outline seen from above: from the Floor up to the Ceiling, for a Beam from its lower edge up to
 * the Ceiling, and for a Plinth from the Floor up to its upper edge.
 */
export const fixtureSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['chimney', 'column', 'stair']), outline: z.array(footprintCorner).min(3) }),
  z.strictObject({ kind: z.literal('beam'), outline: z.array(footprintCorner).min(3), lowerEdge: length }),
  z.strictObject({ kind: z.literal('plinth'), outline: z.array(footprintCorner).min(3), upperEdge: length })
])
export type Fixture = z.infer<typeof fixtureSchema>

/** Whether the Fixture covers the Floor beneath it, leaving none to stand on: a chimney, a column or a Plinth. */
export const isCoveringFloor = ({ kind }: Fixture): boolean =>
  kind === 'chimney' || kind === 'column' || kind === 'plinth'

/** Reports the problems of a Fixture's outline. */
export const checkFixtureOutline = (outline: Corner[], report: (message: string) => void): void => {
  if (!hasEnclosedArea(outline, tolerance)) report('fixturesMustEncloseArea')
  if (!hasNoThickOverlapEitherWay(outline, tolerance)) report('fixturesMustNotIntersectThemselves')
}
