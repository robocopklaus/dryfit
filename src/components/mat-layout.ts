import { Vector3 } from 'three'
import { type Home, surfacesInHome } from '../domain/index.ts'

/** From the mat to the camera, z up as every vector here: the way the camera on a Home's page starts. */
export const towardsCamera = new Vector3(0.6, -1, 0.8).normalize()
/** The way to the right on the page, along the mat. */
const right = new Vector3(0, 0, 1).cross(towardsCamera).normalize()
/** The way up on the page. */
const up = towardsCamera.clone().cross(right)
/** The way along the mat that shows as straight up on the page. */
const away = new Vector3(0, 0, 1).cross(right)
/** How long a metre along `away` shows, in metres on the page. */
const foreshortening = away.dot(up)

/** Between two Homes and around them, in metres on the page: more than whole metres move two neighbours together. */
const gap = 1.5
/** Kept free between a Home and its Name, in metres on the page: more than whole metres move it down. */
const slack = 0.5
/** Kept below a Home for its Name and a message of two lines, in pixels. */
export const nameHeight = 66
/** The least a Home takes in width, in pixels, so its Name has room below a small one. */
const leastWidth = 150
/** The most pixels a metre takes. */
const largestZoom = 60

/** How far the Storey of that index, counted from the lowest, rises in a Home pointed at, in millimetres. */
export const riseOf = (index: number): number => index * 1600

export interface Size {
  readonly width: number
  readonly height: number
}

interface Frame extends Size {
  readonly left: number
  readonly top: number
}

/** A Home and what it takes on the page with its Storeys as they stand and raised, in metres from where its origin shows. */
interface Model extends Size {
  readonly home: Home
  /** The height of the mat, in millimetres from its reference level. */
  readonly base: number
  readonly left: number
  readonly bottom: number
}

export interface PlacedHome extends Pick<Model, 'home' | 'base'> {
  /** Where its origin stands on the mat, in millimetres: whole metres, so the mat's lines are those of its own x and y. */
  readonly at: readonly [x: number, y: number]
  /** What it takes on the page, its Name included, in pixels. */
  readonly frame: Frame
}

interface Layout {
  /** Pixels a metre. */
  readonly zoom: number
  /** How far from the middle of the page the mat shows at most, in millimetres. */
  readonly reach: number
  readonly placed: PlacedHome[]
}

const modelOf = (home: Home): Model => {
  const { groundLevel, storeys } = home
  const base = groundLevel ?? storeys[0]?.elevation ?? 0
  const corners = storeys.flatMap((storey, i) =>
    surfacesInHome(storey).flatMap(surface =>
      surface.corners.flatMap(([x, y, z]) =>
        // What lies below the mat shows through its hole there alone, so it takes no more than the hole.
        [0, riseOf(i)].map(rise => new Vector3(x, y, Math.max(z + rise - base, 0)).divideScalar(1000))
      )
    )
  )
  if (corners.length === 0) return { home, base, left: 0, bottom: 0, width: 0, height: 0 }
  const [xs, ys] = [corners.map(corner => corner.dot(right)), corners.map(corner => corner.dot(up))]
  const [left, bottom] = [Math.min(...xs), Math.min(...ys)]
  return { home, base, left, bottom, width: Math.max(...xs) - left, height: Math.max(...ys) - bottom }
}

/** A row of Homes, its size in pixels with the gap at its left and at its right, but none above or below. */
interface Row extends Size {
  readonly models: Model[]
}

const widthOf = (model: Model, zoom: number): number => Math.max(model.width * zoom, leastWidth)

const rowsOf = (models: Model[], columns: number, zoom: number): Row[] =>
  Array.from({ length: Math.ceil(models.length / columns) }, (_, i) => {
    const row = models.slice(i * columns, (i + 1) * columns)
    return {
      models: row,
      width: row.reduce((sum, model) => sum + widthOf(model, zoom) + gap * zoom, gap * zoom),
      height: (Math.max(...row.map(({ height }) => height)) + slack) * zoom + nameHeight
    }
  })

/** The rows' height with the gaps between and around them, in pixels. */
const heightOf = (rows: Row[], zoom: number): number =>
  rows.reduce((sum, row) => sum + row.height + gap * zoom, gap * zoom)

/**
 * The largest zoom at which the Homes fit the page in that many columns: 1 where the rows run out of its height even so,
 * and 0 where they run out of its width, but in one column.
 */
const zoomFor = (models: Model[], columns: number, { width, height }: Size): number => {
  let [fitting, tooLarge] = [1, largestZoom]
  if (columns > 1 && rowsOf(models, columns, fitting).some(row => row.width > width)) return 0
  // Halved until they lie less than a thousandth of a pixel a metre apart.
  while (tooLarge - fitting > 0.001) {
    const zoom = (fitting + tooLarge) / 2
    const rows = rowsOf(models, columns, zoom)
    if (rows.every(row => row.width <= width) && heightOf(rows, zoom) <= height) fitting = zoom
    else tooLarge = zoom
  }
  return fitting
}

/**
 * Where each Home stands on the start page's mat, whose origin shows in the middle of the page: in rows, in the order
 * given, in as many columns as show them largest, all to one scale.
 */
export const layOut = (homes: Home[], size: Size): Layout => {
  const models = homes.map(modelOf)
  const zooms = models.map((_, i) => zoomFor(models, i + 1, size))
  const zoom = Math.max(...zooms)
  const rows = rowsOf(models, zooms.lastIndexOf(zoom) + 1, zoom)
  const placed: PlacedHome[] = []
  let top = (size.height - heightOf(rows, zoom)) / 2 + gap * zoom
  for (const row of rows) {
    let left = (size.width - row.width) / 2 + gap * zoom
    for (const model of row.models) {
      const width = widthOf(model, zoom)
      // Where its origin would show, in metres from the middle of the page: centred, its lowest corner above its Name.
      const x = (left + width / 2 - size.width / 2) / zoom - model.width / 2 - model.left
      const y = (size.height / 2 - top - row.height + nameHeight) / zoom + slack - model.bottom
      const spot = right
        .clone()
        .multiplyScalar(x)
        .addScaledVector(away, y / foreshortening)
        .round()
      placed.push({
        home: model.home,
        base: model.base,
        at: [spot.x * 1000, spot.y * 1000],
        frame: { left, top, width, height: row.height }
      })
      left += width + gap * zoom
    }
    top += row.height + gap * zoom
  }
  return { zoom, reach: ((size.width + size.height / foreshortening) / 2 / zoom) * 1000, placed }
}
