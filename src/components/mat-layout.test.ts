import assert from 'node:assert/strict'
import test from 'node:test'
import { OrthographicCamera, Vector3 } from 'three'
import { sampleHome } from '../../scripts/sample-home.ts'
import { type Home, type Room, slugOf, surfacesInHome, type WholeHome } from '../domain/index.ts'
import { layOut, type PlacedHome, riseOf, type Size } from './mat-layout.ts'

const saved = ({ name, groundLevel, storeys }: WholeHome): Home => ({
  id: name,
  slug: slugOf(name),
  name,
  groundLevel,
  products: [],
  storeys: storeys.map(storey => ({
    ...storey,
    id: storey.name,
    slug: slugOf(storey.name),
    rooms: storey.rooms.map(room => ({ ...room, id: room.name, slug: slugOf(room.name), furnishings: [] }))
  }))
})

/** A Room 2.4 m high from the corner at x and y on, as wide and as deep. */
const roomAt = (x: number, y: number, width: number, depth: number): Room => {
  const footprint: Room['footprint'] = [
    [x, y],
    [x + width, y],
    [x + width, y + depth],
    [x, y + depth]
  ]
  return {
    name: `Room at ${x}`,
    footprint,
    edges: footprint.map(() => ({ kind: 'wall' })),
    ceiling: [footprint.map(([cornerX, cornerY]) => [cornerX, cornerY, 2400])],
    openings: [],
    fixtures: []
  }
}

const sample = saved(sampleHome)
const gardenFlat = saved({
  name: 'Garden flat',
  storeys: [{ name: 'Flat', elevation: 0, rooms: [roomAt(0, 0, 4200, 3600)] }]
})
const longHouse = saved({
  name: 'Long house',
  storeys: [
    { name: 'Barn', elevation: 0, rooms: [roomAt(0, 0, 24_000, 7000)] },
    { name: 'Loft', elevation: 2800, rooms: [roomAt(14_200, -1500, 9800, 5000)] }
  ]
})
/** High above the Home's reference level, far from its origin and without a Ground level. */
const highFlat = saved({
  name: 'High flat',
  storeys: [
    { name: 'Lower level', elevation: 8400, rooms: [roomAt(30_250, 12_600, 7600, 4000)] },
    { name: 'Upper level', elevation: 11_200, rooms: [roomAt(30_250, 12_600, 7600, 4000)] }
  ]
})
const newPlot = saved({ name: 'New plot', storeys: [] })

const five = [highFlat, gardenFlat, longHouse, newPlot, sample]
const homesByCount = {
  'the sample Home alone': [sample],
  'five Homes': five,
  'nine Homes': [...five, sample, longHouse, gardenFlat, highFlat]
}

/** The space the page's header and the left sidebar leave on the screens `pnpm screenshot` takes. */
const screens = { wide: { width: 1024, height: 752 }, narrow: { width: 390, height: 796 } }

/** What the page keeps free beside each Home and above its Name, in metres, and for its Name, in pixels. */
const [gap, slack, nameHeight] = [1.5, 0.5, 66]

/** Where a point on the mat, z up and in metres, shows on the page, in pixels, seen as on the Home's page. */
const shownAt = ([x, y, z]: number[], { width, height }: Size, zoom: number): Vector3 => {
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 2000)
  camera.position.set(0.6, 0.8, 1).multiplyScalar(700)
  camera.zoom = zoom
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const shown = new Vector3(x, z, -(y ?? 0)).project(camera)
  return new Vector3(((shown.x + 1) / 2) * width, ((1 - shown.y) / 2) * height)
}

/**
 * Each corner of the Home, its Storeys as they stand and raised, in metres from its origin, z from the mat up. What lies
 * below the mat shows through the hole in it alone, so it counts where the hole is.
 */
const cornersOf = ({ groundLevel, storeys }: Home): number[][] =>
  storeys.flatMap((storey, i) =>
    surfacesInHome(storey)
      .flatMap(({ corners }) => corners)
      .flatMap(([x, y, z]) =>
        [0, 1600 * i].map(rise =>
          [x, y, Math.max(0, z + rise - (groundLevel ?? storeys[0]?.elevation ?? 0))].map(length => length / 1000)
        )
      )
  )

const boundsOf = (points: Vector3[]) => {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

/** Where the Home's model shows on the page, its Storeys raised or not. */
const shownBoundsOf = ({ home, at }: PlacedHome, size: Size, zoom: number) =>
  boundsOf(cornersOf(home).map(([x = 0, y = 0, z = 0]) => shownAt([x + at[0] / 1000, y + at[1] / 1000, z], size, zoom)))

const isFitting = (homes: Home[], columns: number, { width, height }: Size, zoom: number): boolean => {
  const sizes = homes.map(home => {
    if (home.storeys.length === 0) return { width: 150, height: 0 }
    const { left, right, top, bottom } = boundsOf(
      cornersOf(home).map(corner => shownAt(corner, { width, height }, zoom))
    )
    return { width: Math.max(150, right - left), height: bottom - top }
  })
  const rows = Array.from({ length: Math.ceil(homes.length / columns) }, (_, row) =>
    sizes.slice(row * columns, (row + 1) * columns)
  )
  const rowHeights = rows.map(row => Math.max(...row.map(home => home.height)) + (slack + gap) * zoom + nameHeight)
  return (
    rows.every(row => row.reduce((sum, home) => sum + home.width + gap * zoom, gap * zoom) <= width) &&
    rowHeights.reduce((sum, rowHeight) => sum + rowHeight, gap * zoom) <= height
  )
}

for (const [screen, size] of Object.entries(screens))
  for (const [count, homes] of Object.entries(homesByCount)) {
    const title = `on the ${screen} screen, with ${count}:`
    const { zoom, placed } = layOut(homes, size)

    test(`${title} each Home has a frame within the page, at least 150 px wide, in their order, and none overlaps another`, () => {
      assert.ok(zoom <= 60)
      assert.deepEqual(
        placed.map(({ home }) => home),
        homes
      )
      for (const [i, { frame }] of placed.entries()) {
        assert.ok(frame.width >= 150)
        assert.ok(frame.left >= 0 && frame.left + frame.width <= size.width)
        assert.ok(frame.top >= 0 && frame.top + frame.height <= size.height)
        // Beside the one before it, or in a row below.
        const before = placed[i - 1]?.frame
        if (before)
          assert.ok(
            frame.top === before.top
              ? frame.left >= before.left + before.width
              : frame.top >= Math.max(...placed.slice(0, i).map(other => other.frame.top + other.frame.height))
          )
      }
    })

    test(`${title} each Home stands moved by whole metres, its Storeys raised, within its frame to within 1 m`, () => {
      for (const model of placed) {
        assert.ok(model.at.every(length => Number.isInteger(length / 1000)))
        if (model.home.storeys.length === 0) continue
        const { left, right, top, bottom } = shownBoundsOf(model, size, zoom)
        const { frame } = model
        assert.ok(left >= frame.left - zoom, `${model.home.name} reaches ${frame.left - left} px too far left`)
        assert.ok(right <= frame.left + frame.width + zoom, model.home.name)
        assert.ok(top >= frame.top - zoom, `${model.home.name} reaches ${frame.top - top} px too far up`)
        // Never onto its Name.
        assert.ok(bottom <= frame.top + frame.height - nameHeight, model.home.name)
      }
    })

    test(`${title} no Home leaves the page or reaches another, its Storeys raised`, () => {
      const shown = placed
        .filter(({ home }) => home.storeys.length > 0)
        .map(model => ({ name: model.home.name, ...shownBoundsOf(model, size, zoom) }))
      for (const [i, { name, left, right, top, bottom }] of shown.entries()) {
        assert.ok(left >= 0 && right <= size.width && top >= 0 && bottom <= size.height, name)
        for (const other of shown.slice(0, i))
          assert.ok(other.right <= left || right <= other.left || other.bottom <= top, `${name} reaches ${other.name}`)
      }
    })

    test(`${title} no number of columns fits them drawn 5 % larger`, () => {
      assert.deepEqual(
        homes.map((_, i) => i + 1).filter(columns => isFitting(homes, columns, size, zoom * 1.05)),
        []
      )
    })
  }

test('twelve Homes as large as the sample Home fit the narrow screen', () => {
  const { width, height } = screens.narrow
  const { placed } = layOut(Array<Home>(12).fill(sample), screens.narrow)
  assert.equal(placed.length, 12)
  for (const { frame } of placed) {
    assert.ok(frame.left >= 0 && frame.left + frame.width <= width)
    assert.ok(frame.top >= 0 && frame.top + frame.height <= height)
  }
})

test('more Homes than fit the page run out of it above and below alone, in as many columns as it is wide enough for', () => {
  for (const [{ width, height }, columns] of [
    [screens.narrow, 2],
    [screens.wide, 6]
  ] as const) {
    const { placed } = layOut(Array<Home>(100).fill(sample), { width, height })
    const [first] = placed
    assert.equal(placed.filter(({ frame }) => frame.top === first?.frame.top).length, columns)
    assert.ok(placed.every(({ frame }) => frame.left >= 0 && frame.left + frame.width <= width))
  }
})

test('a small Home alone is drawn at 60 px a metre at most', () => {
  const { zoom } = layOut([gardenFlat], screens.wide)
  assert.ok(zoom <= 60 && zoom > 59.9, `${zoom} px a metre`)
})

test('a Home stands on the mat at its Ground level, or without one with its lowest Storey', () => {
  const { placed } = layOut([{ ...gardenFlat, groundLevel: -300 }, highFlat], screens.wide)
  assert.deepEqual(
    placed.map(({ base }) => base),
    [-300, 8400]
  )
})

test('each Storey rises 1.6 m further than the one below it, and the lowest stays', () => {
  assert.deepEqual([0, 1, 2, 3].map(riseOf), [0, 1600, 3200, 4800])
})
