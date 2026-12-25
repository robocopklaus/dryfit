import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atticStudy, lightOak, oak, whitePaint } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, wall } from '../../../scripts/sample-data.ts'
import { type Room, roomSchema, type Surface, surfacesInHome, surfacesOf } from '../index.ts'

interface Issue {
  path: PropertyKey[]
  message: string
}

/** Asserts the Room is rejected with exactly these issues. */
const rejectsWith = (room: unknown, ...issues: Issue[]): void => {
  const { error } = roomSchema.safeParse(room)
  assert.ok(error)
  assert.deepEqual(
    error.issues.map(({ path, message }) => ({ path, message })),
    issues
  )
}

const boards = { kind: 'boards', length: 2200, width: 180 } as const
const tiles = { kind: 'tiles', length: 600, width: 300 } as const

/** The Study with its Floor laid so. */
const studyWithFloor = (laidWith: object): object => ({ ...atticStudy, floorFinish: { ...lightOak, laidWith } })

test('a Floor, all Walls and a single Wall may each be laid with boards or tiles', () => {
  for (const laidWith of [boards, tiles])
    for (const room of [
      studyWithFloor({ ...laidWith, along: 3 }),
      { ...atticStudy, wallFinish: { ...whitePaint, laidWith } },
      { ...atticStudy, edges: [wall, wall, wall, { kind: 'wall', finish: { ...whitePaint, laidWith } }] }
    ])
      assert.deepEqual(roomSchema.parse(room), room)
})

test('a Floor laid with boards or tiles that does not say which edge they run along is rejected', () => {
  rejectsWith(studyWithFloor(boards), {
    path: ['floorFinish', 'laidWith', 'along'],
    message: 'Invalid input: expected number, received undefined'
  })
})

test('a Floor laid along an edge its Footprint lacks is rejected', () => {
  for (const along of [-1, 4])
    rejectsWith(studyWithFloor({ ...boards, along }), {
      path: ['floorFinish', 'laidWith', 'along'],
      message: 'floorFinishMustReferenceExistingEdge'
    })
})

test('a Floor laid along an edge its Footprint lacks is rejected beside its other issues', () => {
  rejectsWith(
    studyWithFloor({ ...boards, width: 0, along: 4 }),
    { path: ['floorFinish', 'laidWith', 'width'], message: 'Too small: expected number to be >0' },
    { path: ['floorFinish', 'laidWith', 'along'], message: 'floorFinishMustReferenceExistingEdge' }
  )
})

test('a Wall laid along an edge is rejected, as its boards or tiles always run level', () => {
  const finish = { ...whitePaint, laidWith: { ...tiles, along: 0 } }
  const message = 'Unrecognized key: "along"'
  rejectsWith({ ...atticStudy, wallFinish: finish }, { path: ['wallFinish', 'laidWith'], message })
  rejectsWith(
    { ...atticStudy, edges: [wall, wall, wall, { kind: 'wall', finish }] },
    { path: ['edges', 3, 'finish', 'laidWith'], message }
  )
})

test('boards or tiles without a length or a width are rejected', () => {
  const message = 'Too small: expected number to be >0'
  for (const side of ['length', 'width']) {
    const laidWith = { ...tiles, [side]: 0 }
    rejectsWith(studyWithFloor({ ...laidWith, along: 0 }), { path: ['floorFinish', 'laidWith', side], message })
    rejectsWith(
      { ...atticStudy, wallFinish: { ...whitePaint, laidWith } },
      { path: ['wallFinish', 'laidWith', side], message }
    )
  }
})

test('a Ceiling or a Fixture laid with boards or tiles is rejected', () => {
  const message = 'Unrecognized key: "laidWith"'
  rejectsWith(
    { ...atticStudy, ceilingFinish: { ...whitePaint, laidWith: tiles } },
    { path: ['ceilingFinish'], message }
  )
  rejectsWith(
    {
      ...atticStudy,
      fixtures: atticStudy.fixtures.map(fixture => ({ ...fixture, finish: { ...oak, laidWith: tiles } }))
    },
    { path: ['fixtures', 0, 'finish'], message }
  )
})

/** What each surface of the term is laid with, in order. */
const laidWithOf = (surfaces: Surface[], term: Surface['term']): Surface['laidWith'][] =>
  surfaces.filter(surface => surface.term === term).map(({ laidWith }) => laidWith)

/** The Study with a slanted front Wall, its Floor laid along it, all its Walls tiled but the gable Wall with boards. */
const slantedStudy: Room = {
  ...atticStudy,
  footprint: [
    [0, 0],
    [4200, 700],
    [4200, 3600],
    [0, 3600]
  ],
  floorFinish: { ...lightOak, laidWith: { ...boards, along: 0 } },
  wallFinish: { ...whitePaint, laidWith: tiles },
  edges: [wall, wall, wall, { kind: 'wall', finish: { ...oak, laidWith: boards } }]
}

test('the Floor starts its boards at the edge it is laid along, at its first corner, on a slanted edge too', () => {
  assert.deepEqual(laidWithOf(surfacesOf(slantedStudy), 'floor'), [
    {
      ...boards,
      edge: [
        [0, 0, 0],
        [4200, 700, 0]
      ]
    }
  ])
})

test("a Floor may be laid along an Open edge, and each Wall starts its tiles at the Floor, at its edge's first corner", () => {
  const surfaces = surfacesOf({
    ...coveredBalcony,
    floorFinish: { ...lightOak, laidWith: { ...tiles, along: 1 } },
    wallFinish: { ...whitePaint, laidWith: tiles }
  })
  assert.deepEqual(laidWithOf(surfaces, 'floor'), [
    {
      ...tiles,
      edge: [
        [5500, -1500, 0],
        [5500, 0, 0]
      ]
    }
  ])
  assert.deepEqual(laidWithOf(surfaces, 'wall'), [
    {
      ...tiles,
      edge: [
        [5500, 0, 0],
        [2500, 0, 0]
      ]
    }
  ])
  assert.deepEqual(laidWithOf(surfaces, 'railing'), [undefined, undefined, undefined])
})

test('on a Storey above the reference level, the Floor and each Wall start their boards or tiles at its elevation', () => {
  const surfaces = surfacesInHome({
    id: '',
    slug: '',
    name: 'Attic',
    elevation: 2800,
    rooms: [{ id: '', slug: '', ...slantedStudy, furnishings: [] }]
  })
  assert.deepEqual(laidWithOf(surfaces, 'floor'), [
    {
      ...boards,
      edge: [
        [0, 0, 2800],
        [4200, 700, 2800]
      ]
    }
  ])
  assert.deepEqual(laidWithOf(surfaces, 'wall'), [
    {
      ...tiles,
      edge: [
        [0, 0, 2800],
        [4200, 700, 2800]
      ]
    },
    {
      ...tiles,
      edge: [
        [4200, 700, 2800],
        [4200, 3600, 2800]
      ]
    },
    {
      ...tiles,
      edge: [
        [4200, 3600, 2800],
        [0, 3600, 2800]
      ]
    },
    {
      ...boards,
      edge: [
        [0, 3600, 2800],
        [0, 0, 2800]
      ]
    }
  ])
  for (const surface of surfaces)
    if (surface.term === 'ceiling' || surface.term === 'fixture') assert.ok(!('laidWith' in surface))
})

test('a loaded Room whose Floor is laid along an edge its Footprint lacks, or one of no length, shows its Floor in the colour alone', () => {
  const [corner = [0, 0], ...others] = atticStudy.footprint
  for (const [footprint, along] of [
    [atticStudy.footprint, 4],
    [[corner, corner, ...others], 0]
  ] satisfies [Room['footprint'], number][]) {
    const surfaces = surfacesOf({
      ...atticStudy,
      footprint,
      floorFinish: { ...lightOak, laidWith: { ...boards, along } }
    })
    const [floor] = surfaces.filter(({ term }) => term === 'floor')
    assert.ok(floor)
    assert.equal(floor.colour, lightOak.colour)
    assert.ok(!('laidWith' in floor))
  }
})
