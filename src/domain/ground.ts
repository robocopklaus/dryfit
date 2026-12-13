import type { Home } from './home.ts'
import type { Surface } from './surfaces.ts'

/** How far the ground reaches beyond the Home's Rooms on every side, in millimetres. */
const groundMargin = 3000

/**
 * The ground around the Home, none without a Ground level or a Room: a level rectangle at the Ground level reaching
 * beyond every Room, with the Footprint of each Room of a Storey below the Ground level cut out of it.
 */
export const groundOf = ({ groundLevel, storeys }: Home): Surface[] => {
  const corners = storeys.flatMap(({ rooms }) => rooms.flatMap(({ footprint }) => footprint))
  if (groundLevel === undefined || corners.length === 0) return []
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
  const [left, right] = [Math.min(...xs) - groundMargin, Math.max(...xs) + groundMargin]
  const [front, back] = [Math.min(...ys) - groundMargin, Math.max(...ys) + groundMargin]
  return [
    {
      term: 'groundLevel',
      corners: [
        [left, front, groundLevel],
        [right, front, groundLevel],
        [right, back, groundLevel],
        [left, back, groundLevel]
      ],
      holes: storeys
        .filter(({ elevation }) => elevation < groundLevel)
        .flatMap(({ rooms }) => rooms)
        .map(({ footprint }) => footprint.toReversed().map(([x, y]) => [x, y, groundLevel]))
    }
  ]
}
