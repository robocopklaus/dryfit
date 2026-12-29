import { z } from 'zod'
import { colourSchema } from './colour.ts'
import { letterOrDigit } from './name.ts'
import type { Room } from './room.ts'
import { length } from './tolerance.ts'

/**
 * What every Finish has, and all a Ceiling's or a Fixture's does: its colour and, optionally, what it is called, such as
 * light oak parquet.
 */
export const finishSchema = z.strictObject({
  colour: colourSchema,
  // A letter or digit, as a Name needs, but no Name: two Rooms may share one Finish.
  description: z.string().regex(letterOrDigit, 'descriptionMustContainLetterOrDigit').optional()
})

export type Finish = z.infer<typeof finishSchema>

/**
 * The boards or tiles a surface is laid with, and the size of one: `length` runs along the edge their rows start at,
 * boards with their ends offset from row to row, tiles in a straight grid.
 */
const laidWithSchema = z.strictObject({ kind: z.enum(['boards', 'tiles']), length, width: length })

export type LaidWith = z.infer<typeof laidWithSchema>

/** A Wall's Finish: its boards or tiles run level, their rows starting at the Floor. */
export const wallFinishSchema = finishSchema.extend({ laidWith: laidWithSchema.optional() })

export type WallFinish = z.infer<typeof wallFinishSchema>

/** A Floor's Finish: its boards or tiles run along an edge of the Footprint, named by its index. */
export const floorFinishSchema = finishSchema.extend({ laidWith: laidWithSchema.extend({ along: z.int() }).optional() })

export type FloorFinish = z.infer<typeof floorFinishSchema>

/** By edge of the Footprint, the Finish of the Wall above it: its own, or else the one for all Walls. */
export const wallFinishesOf = ({ edges, wallFinish }: Pick<Room, 'edges' | 'wallFinish'>): (WallFinish | undefined)[] =>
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

/** What in a Room takes a Finish, its Walls together, its Fixtures left out. */
export type FinishablePart = 'floor' | 'walls' | 'ceiling'

/** Which of the Room's Floor, Walls and Ceiling have no Finish: its Walls when any of them has none. */
export const partsWithoutFinishOf = ({
  edges,
  ceiling,
  floorFinish,
  wallFinish,
  ceilingFinish
}: Room): FinishablePart[] => {
  const hasBareWall = edges.some(edge => edge.kind === 'wall' && !(edge.finish ?? wallFinish))
  return [
    ...(floorFinish ? [] : ['floor' as const]),
    ...(hasBareWall ? ['walls' as const] : []),
    ...(ceiling.length > 0 && !ceilingFinish ? ['ceiling' as const] : [])
  ]
}
