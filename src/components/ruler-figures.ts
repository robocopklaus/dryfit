/**
 * The direction of each of the folding ruler's nine segments, from its first to its last, in degrees clockwise from the
 * right. Its ticks lie to the right of where a segment leads, so a figure that runs clockwise has them inside.
 */
export type Directions = readonly number[]

/** Two segments of the house's roof span half the width of its floor, three segments long. */
const pitch = (Math.acos(1.5 / 2) * 180) / Math.PI

/** What the ruler is folded into on a page with nothing to show. */
export const rulerFigures = {
  house: [-90, -pitch, -pitch, pitch, pitch, 90, 180, 180, 180],
  stair: [0, -90, 0, -90, 0, -90, 0, -90, 0],
  room: [180, -90, -90, 0, 0, 90, 0, 90, 180],
  tangle: [-215, -345, -130, -345, -215, -140, -285, -205, -75]
} satisfies Record<string, Directions>

export type RulerFigureName = keyof typeof rulerFigures

interface Hinge {
  readonly x: number
  /** Down, as in an SVG. */
  readonly y: number
}

/** Both ends of the ruler and each hinge between them, from its start, in lengths of a segment. */
export const hingesOf = (directions: Directions): Hinge[] =>
  directions.reduce<Hinge[]>(
    (hinges, direction) => {
      const { x, y } = hinges.at(-1) ?? { x: 0, y: 0 }
      const angle = (direction * Math.PI) / 180
      return [...hinges, { x: x + Math.cos(angle), y: y + Math.sin(angle) }]
    },
    [{ x: 0, y: 0 }]
  )
