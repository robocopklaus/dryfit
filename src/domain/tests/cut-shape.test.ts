import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ceilingOver } from '../../../scripts/reference-geometry.ts'
import { atticBedroom, atticStudy } from '../../../scripts/sample-attic.ts'
import { coveredBalcony, kitchen, kitchenDiner } from '../../../scripts/sample-data.ts'
import { sampleProducts, sideboards, wardrobes } from '../../../scripts/sample-furnishings.ts'
import { sampleHome } from '../../../scripts/sample-home.ts'
import { boxesInHome, boxesOf, type Piece, type PieceBox, type Room } from '../index.ts'

type CutFace = NonNullable<PieceBox['cutFaces']>[number]
type Corner = CutFace['outline'][number]

/** The cut cabinet's box in the Room, 1000 mm wide and 600 mm deep, set out from edge 0 unless changed. */
const cutBox = (room: Room, height: number, changes: Partial<Piece> = {}): PieceBox => {
  const product = { name: 'Cut cabinet', width: 1000, depth: 600, height, isCutToCeiling: true }
  const piece = { product: 'Cut cabinet', edge: 0, offset: 0, distance: 0, turn: 0, elevation: 0, ...changes }
  const [box] = boxesOf(room, { name: 'Test', pieces: [piece] }, [product])
  assert.ok(box)
  return box
}

/** The boxes of the Study's Wardrobes. */
const [slopingAlongWidth, slopingAlongDepth] = boxesOf(atticStudy, wardrobes, sampleProducts)
assert.ok(slopingAlongWidth && slopingAlongDepth)

/** Twice the area the polygon encloses seen from above, positive where it faces up. */
const areaFromAbove = (corners: Corner[]): number =>
  corners.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = corners[(i + 1) % corners.length] ?? [x, y]
    return sum + x * nextY - nextX * y
  }, 0)

/** The corners, rounded to the millimetre, of each face that faces up, in an order of their own, as the clipper picks where one starts. */
const topsOf = ({ cutFaces = [] }: PieceBox): string[][] =>
  cutFaces
    .filter(({ outline }) => areaFromAbove(outline) > 1)
    .map(({ outline }) => outline.map(corner => corner.map(Math.round).join(' ')).toSorted())
    .toSorted((a, b) => String(a).localeCompare(String(b)))

/** The volume of the pyramids from the origin to the polygon, positive where it faces away from it. */
const volumeTo = ([first, ...others]: Corner[]): number =>
  others.slice(1).reduce((sum, [cx, cy, cz], i) => {
    const [[ax, ay, az], [bx, by, bz]] = [first ?? [0, 0, 0], others[i] ?? [0, 0, 0]]
    return sum + (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6
  }, 0)

/**
 * The volume the faces enclose, in litres: the one the shape has only if they close it, each facing outwards.
 */
const litresOf = ({ cutFaces = [] }: Pick<PieceBox, 'cutFaces'>): number =>
  Math.round(
    cutFaces.flatMap(({ outline, holes }) => [outline, ...holes]).reduce((sum, ring) => sum + volumeTo(ring), 0) / 1e6
  )

test('a cut Piece under a slope rising along its width slopes with it, then runs level at its height', () => {
  assert.deepEqual(topsOf(slopingAlongWidth), [
    ['3600 0 800', '3600 1200 2000', '4200 0 800', '4200 1200 2000'],
    ['3600 1200 2000', '3600 1400 2000', '4200 1200 2000', '4200 1400 2000']
  ])
  // 600 deep, over 1200 of its width 1400 high in the mean and over 200 of it 2000 high.
  assert.equal(litresOf(slopingAlongWidth), 1248)
})

test('a cut Piece under a slope rising along its depth slopes with it from its back to its front', () => {
  assert.deepEqual(topsOf(slopingAlongDepth), [['1800 3000 1400', '1800 3600 800', '3200 3000 1400', '3200 3600 800']])
  // 1400 wide, 600 deep and 1100 high in the mean.
  assert.equal(litresOf(slopingAlongDepth), 924)
})

test('a cut Piece in the corner of a hipped roof is cut by both slopes, which meet over it', () => {
  // Both slopes rise from 800 at their Walls by 1 mm per mm, meeting over the diagonal from the corner.
  const room: Room = {
    ...atticStudy,
    footprint: [
      [0, 0],
      [3000, 0],
      [3000, 3000],
      [0, 3000]
    ],
    ceiling: [
      [
        [0, 0, 800],
        [3000, 0, 800],
        [3000, 3000, 3800]
      ],
      [
        [0, 0, 800],
        [3000, 3000, 3800],
        [0, 3000, 800]
      ]
    ]
  }
  const box = cutBox(room, 2000)
  assert.deepEqual(topsOf(box), [
    ['0 0 800', '0 600 800', '600 600 1400'],
    ['0 0 800', '1000 0 800', '1000 600 1400', '600 600 1400']
  ])
  // 800 mm high over 1000 by 600, and up to 600 mm more towards the front and away from the corner: 72 litres over the
  // 600 by 600 in the corner and 72 over the rest.
  assert.equal(litresOf(box), 480 + 72 + 72)
})

test('a cut Piece turned by an angle slopes with the Ceiling over where it stands', () => {
  // Turned by 45°, its centre at (1500, 600), half its extent along x and y 565.685 mm.
  const box = cutBox(atticStudy, 2000, { offset: 1000, distance: 300, turn: 45 })
  assert.deepEqual(topsOf(box), [['1359 34 834', '1641 1166 1966', '2066 741 1541', '934 459 1259']])
  // As high in the mean as over its centre.
  assert.equal(litresOf(box), 840)
})

/** The height of the Study's Ceiling over a point inside it: 800 at both knee walls, rising to 2400 between its slopes. */
const studyCeilingAt = (y: number): number => 800 + Math.min(y, 1600, 3600 - y)

test('a cut Piece turned by any angle fills the space under the Ceiling and its height, and rises above neither', () => {
  const [height, cells] = [2000, 100]
  for (let turn = 0; turn < 360; turn += 7)
    for (const cy of [700, 1300, 1900, 2700]) {
      // Its centre in the middle between the Study's gables, so no corner lies outside the Footprint.
      const { corners, cutFaces = [] } = cutBox(atticStudy, height, { offset: 1600, distance: cy - 300, turn })
      const placed = `turned by ${turn}° about y ${cy}`
      for (const [, y, z] of cutFaces.flatMap(({ outline, holes }) => [outline, ...holes].flat()))
        assert.ok(z <= Math.min(studyCeilingAt(y), height) + 0.1, `${placed}: ${z} high at y ${y}`)
      const [a = [0, 0], b = [0, 0], , d = [0, 0]] = corners
      const middles = Array.from({ length: cells }, (_, i) => (i + 0.5) / cells)
      const meanHeight =
        middles
          .flatMap(s => middles.map(t => a[1] + s * (b[1] - a[1]) + t * (d[1] - a[1])))
          .reduce((sum, y) => sum + Math.min(studyCeilingAt(y), height), 0) /
        cells ** 2
      const litres = litresOf({ cutFaces })
      assert.ok(Math.abs(litres - 0.6 * meanHeight) < 1, `${placed}: ${litres} litres, not ${0.6 * meanHeight}`)
    }
})

/**
 * How far the faces are from closing a shape, in mm²: the length of the sum of their areas as vectors along their
 * normals, which cancel out where they close one.
 */
const openingOf = ({ cutFaces = [] }: PieceBox): number => {
  const rings = cutFaces.flatMap(({ outline, holes }) => [outline, ...holes])
  const sums = [
    rings.map(ring => ring.map(([x, y]): Corner => [x, y, 0])),
    rings.map(ring => ring.map(([, y, z]): Corner => [y, z, 0])),
    rings.map(ring => ring.map(([x, , z]): Corner => [z, x, 0]))
  ].map(seen => seen.reduce((sum, ring) => sum + areaFromAbove(ring) / 2, 0))
  return Math.hypot(...sums)
}

test('a cut Piece fills the space under the Ceiling in every sample Room, wherever it stands and however it is turned', () => {
  const [height, cells] = [2700, 20]
  const middles = Array.from({ length: cells }, (_, i) => (i + 0.5) / cells)
  const rooms: Room[] = sampleHome.storeys.flatMap(storey => storey.rooms)
  for (const room of rooms) {
    const ceilingAt = ceilingOver(room.ceiling)
    for (const edge of room.footprint.keys())
      for (const distance of [0, 700, 1500])
        for (let turn = 0; turn < 360; turn += 7) {
          const piece = { edge, offset: 400, distance, turn }
          const placed = `in the ${room.name} at ${JSON.stringify(piece)}`
          const box = cutBox(room, height, piece)
          // A strip within the Tolerance along a side may be left out: 5 mm by at most the box's diagonal of 1166 mm.
          const opening = openingOf(box)
          assert.ok(opening < 5 * 1166, `${opening} mm² open ${placed}`)
          const [a = [0, 0], b = [0, 0], , d = [0, 0]] = box.corners
          const heights = middles.flatMap(s =>
            middles.map(t => {
              const [x, y] = [0, 1].map(
                i => (a[i] ?? 0) + s * ((b[i] ?? 0) - (a[i] ?? 0)) + t * ((d[i] ?? 0) - (a[i] ?? 0))
              )
              return Math.min(ceilingAt([x ?? 0, y ?? 0]), height)
            })
          )
          const litres = (0.6 * heights.reduce((sum, z) => sum + z, 0)) / heights.length
          // Where the Ceiling steps or ends, the cells along it are counted whole.
          assert.ok(Math.abs(litresOf(box) - litres) < 40, `${litresOf(box)} litres, not ${litres} ${placed}`)
        }
  }
})

test('a cut Piece stays uncut where the Footprint is open to the sky', () => {
  // The Balcony's Ceiling, 2500 mm high, ends at y −600 and counts up to the Tolerance beyond.
  const box = cutBox(coveredBalcony, 3000, { edge: 3, offset: 500, distance: 200 })
  assert.deepEqual(topsOf(box), [
    ['2700 -1500 3000', '2700 -605 3000', '3300 -1500 3000', '3300 -605 3000'],
    ['2700 -500 2500', '2700 -605 2500', '3300 -500 2500', '3300 -605 2500']
  ])
  assert.equal(litresOf(box), Math.round(0.6 * (895 * 3 + 105 * 2.5)))
})

test('a cut Piece under a ridge whose two slopes were measured apart within the Tolerance shows no sliver between them', () => {
  // 100 mm off the Bedroom's gable, from y 1300 to 2300, across the 3 mm between its slopes at y 1799 and 1802.
  const box = cutBox(atticBedroom, 3000, { edge: 1, offset: 1300, distance: 100 })
  assert.deepEqual(topsOf(box), [
    ['6700 1300 2300', '6700 1802 2802', '7300 1300 2300', '7300 1802 2802'],
    ['6700 1802 2798', '6700 2300 2300', '7300 1802 2798', '7300 2300 2300']
  ])
  assert.equal(litresOf(box), Math.round(0.6 * (502 * 2.551 + 498 * 2.549)))
})

test('a cut Piece against a Wall its Ceiling was measured short of within the Tolerance shows no sliver along it', () => {
  // Against the Bedroom's gable at x 7400, whose Ceiling ends at x 7397, and reaching 4 mm past it.
  for (const width of [0, 4]) {
    const box = cutBox(atticBedroom, 3000, { offset: 2200 + width })
    assert.equal(topsOf(box).length, 1)
    assert.equal(litresOf(box), 780)
  }
})

test('a cut Piece under a Ceiling that steps steps with it', () => {
  // Along the Kitchen-diner's edge 0 from x 6200 to 7200, its Ceiling stepping from 2200 to 2500 at x 6600.
  const box = cutBox(kitchenDiner, 2300, { offset: 200 })
  assert.deepEqual(topsOf(box), [
    ['6200 2800 2200', '6200 3400 2200', '6600 2800 2200', '6600 3400 2200'],
    ['6600 2800 2300', '6600 3400 2300', '7200 2800 2300', '7200 3400 2300']
  ])
  assert.equal(litresOf(box), 0.6 * (400 * 2.2 + 600 * 2.3))
})

test('a cut Piece around a Ceiling smaller than it is cut under that alone', () => {
  // A Ceiling 200 by 200 and 2000 high amid the Kitchen, open to the sky around it, counting up to 5 mm beyond.
  const ceiling: Room['ceiling'] = [
    [
      [6400, 200, 2000],
      [6600, 200, 2000],
      [6600, 400, 2000],
      [6400, 400, 2000]
    ]
  ]
  const box = cutBox({ ...kitchen, fixtures: [], ceiling }, 3000)
  assert.equal(litresOf(box), Math.round(0.6 * 3000 - 0.21 * 0.21 * 1000))
})

test('a cut Piece hanging into the slope is left only where the Ceiling lies above its underside', () => {
  // Its underside at 900, under the slope from 800 at its back to 1400 at its front.
  const box = cutBox(atticStudy, 1000, { elevation: 900 })
  assert.deepEqual(topsOf(box), [['0 100 900', '0 600 1400', '1000 100 900', '1000 600 1400']])
  assert.equal(litresOf(box), 125)
  // Hung above the Ceiling everywhere, nothing of it is left.
  assert.deepEqual(cutBox(atticStudy, 1000, { elevation: 1500 }).cutFaces, [])
})

test('a Piece of a Product not cut to the Ceiling has no cut faces', () => {
  assert.deepEqual(
    boxesOf(atticStudy, sideboards, sampleProducts).map(box => 'cutFaces' in box),
    [false]
  )
})

test("a cut Piece's shape is raised by its Storey's elevation in the Home's frame", () => {
  const furnishings = [{ ...wardrobes, id: '', slug: 'wardrobes' }]
  const rooms = [{ ...atticStudy, id: '', slug: 'study', furnishings, chosenFurnishing: wardrobes.name }]
  const attic = { id: '', slug: 'attic', name: 'Attic', elevation: 2800, rooms }

  const boxes = boxesInHome(attic, sampleProducts)

  assert.deepEqual(boxes.flatMap(topsOf), [
    ['3600 0 3600', '3600 1200 4800', '4200 0 3600', '4200 1200 4800'],
    ['3600 1200 4800', '3600 1400 4800', '4200 1200 4800', '4200 1400 4800'],
    ['1800 3000 4200', '1800 3600 3600', '3200 3000 4200', '3200 3600 3600']
  ])
  assert.deepEqual(boxes.map(litresOf), [1248, 924])
})
