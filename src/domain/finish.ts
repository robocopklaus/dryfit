import { z } from 'zod'
import { colourSchema } from './colour.ts'
import { letterOrDigit } from './name.ts'
import type { Room } from './room.ts'

/** A Finish: its colour and, optionally, what it is called, such as light oak parquet. */
export const finishSchema = z.strictObject({
  colour: colourSchema,
  // A letter or digit, as a Name needs, but no Name: two Rooms may share one Finish.
  description: z.string().regex(letterOrDigit, 'descriptionMustContainLetterOrDigit').optional()
})

export type Finish = z.infer<typeof finishSchema>

/** By edge of the Footprint, the Finish of the Wall above it: its own, or else the one for all Walls. */
export const wallFinishesOf = ({ edges, wallFinish }: Pick<Room, 'edges' | 'wallFinish'>): (Finish | undefined)[] =>
  edges.map(edge => (edge.kind === 'wall' ? (edge.finish ?? wallFinish) : undefined))

/** What a Room's Finishes are called, by the surfaces that show them. */
export interface FinishDescriptions {
  readonly floor: string[]
  readonly walls: string[]
  readonly ceiling: string[]
  readonly fixtures: string[]
}

/** Each description the Finishes have, once, in their order. */
const descriptionsIn = (finishes: (Finish | undefined)[]): string[] => [
  ...new Set(finishes.flatMap(finish => finish?.description ?? []))
]

/**
 * What the Room's Finishes are called: the Walls' in the order of the edges, leaving out the one for all Walls where
 * each has its own, and the Ceiling's only where there is one.
 */
export const finishDescriptionsOf = (room: Room): FinishDescriptions => ({
  floor: descriptionsIn([room.floorFinish]),
  walls: descriptionsIn(wallFinishesOf(room)),
  ceiling: descriptionsIn(room.ceiling.length > 0 ? [room.ceilingFinish] : []),
  fixtures: descriptionsIn(room.fixtures.map(({ finish }) => finish))
})
