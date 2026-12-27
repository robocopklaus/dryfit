// PROTOTYPE, throwaway: where variants C and D stand each Home on the mat and how large, without JSX.
import { Vector3, type Vector3Tuple } from 'three'
import { type Home, surfacesInHome } from '../domain/index.ts'

/** In the Homes' frame, z up, as every vector here: from the mat to the camera, as on the Home page. */
export const towardsCamera = new Vector3(0.6, -1, 0.8).normalize()
const right = new Vector3(0, 0, 1).cross(towardsCamera).normalize()
const up = towardsCamera.clone().cross(right)
/** Along the mat, away from the camera. */
const away = new Vector3(0, 0, 1).cross(right).normalize()
/** How much of a step along the mat, away from the camera, shows on screen. */
const foreshortening = away.dot(up)

/** Between two Homes and around them, in metres on screen. */
const gap = 1.5
/** Kept for a Home's Name below it, and a line of text, in pixels. */
export const nameHeight = 66
/** Kept free above a Home's Name, in metres: what moving it by whole metres may lower it by on screen. */
const slack = 0.5
/** The least a Home takes on screen, in pixels, so its Name has room below a small one. */
const leastWidth = 150
/** How far the Storeys of the Home pointed at rise off one another, in metres. */
export const rise = 1.6

interface Model {
  readonly home: Home
  /** The height of the mat in the Home's frame, in millimetres. */
  readonly base: number
  /** On screen, in metres, from where the Home's origin shows. */
  readonly left: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

export const modelOf = (home: Home): Model => {
  const base = home.groundLevel ?? home.storeys[0]?.elevation ?? 0
  // With its Storeys risen too, so none leaves the page then.
  const corners = home.storeys.flatMap((storey, i) =>
    surfacesInHome(storey)
      .flatMap(({ corners: points }) => points)
      .flatMap(([x, y, z]) =>
        [0, i * rise * 1000].map(risen => new Vector3(x, y, Math.max(z - base + risen, 0)).divideScalar(1000))
      )
  )
  if (corners.length === 0) return { home, base, left: 0, bottom: 0, width: 6, height: 1 }
  const xs = corners.map(corner => corner.dot(right))
  const ys = corners.map(corner => corner.dot(up))
  const [left, bottom] = [Math.min(...xs), Math.min(...ys)]
  return { home, base, left, bottom, width: Math.max(...xs) - left, height: Math.max(...ys) - bottom }
}

export interface Size {
  readonly width: number
  readonly height: number
}

interface Frame extends Size {
  readonly left: number
  readonly top: number
}

export interface Placed extends Model {
  /** Where the Home's origin stands on the mat, in whole metres, so its own metres fall on the mat's lines. */
  readonly at: Vector3Tuple
  /** The Home's frame on screen, in pixels, its Name's line included. */
  readonly frame: Frame
}

interface Layout {
  /** Pixels a metre. */
  readonly zoom: number
  readonly placed: Placed[]
}

interface Row {
  readonly models: Model[]
  /** In pixels. */
  readonly width: number
  readonly height: number
}

const cellWidth = (model: Model, zoom: number): number => Math.max(model.width * zoom, leastWidth)

const rowsAt = (models: Model[], columns: number, zoom: number): Row[] =>
  Array.from({ length: Math.ceil(models.length / columns) }, (_, k) => {
    const row = models.slice(k * columns, (k + 1) * columns)
    return {
      models: row,
      width: row.reduce((sum, model) => sum + cellWidth(model, zoom) + gap * zoom, gap * zoom),
      height: (Math.max(...row.map(model => model.height)) + slack) * zoom + nameHeight
    }
  })

const heightOf = (rows: Row[], zoom: number): number =>
  rows.reduce((sum, row) => sum + row.height + gap * zoom, gap * zoom)

/** The largest zoom at which the Homes fit the page in so many columns. */
const zoomFor = (models: Model[], columns: number, { width, height }: Size): number => {
  let [fits, isTooLarge] = [1, 60]
  for (let i = 0; i < 20; i++) {
    const zoom = (fits + isTooLarge) / 2
    const rows = rowsAt(models, columns, zoom)
    if (rows.every(row => row.width <= width) && heightOf(rows, zoom) <= height) fits = zoom
    else isTooLarge = zoom
  }
  return fits
}

/** The Homes in rows, in as many columns as show them largest. */
export const layOut = (models: Model[], { width, height }: Size): Layout => {
  const zooms = models.map((_, i) => zoomFor(models, i + 1, { width, height }))
  const zoom = Math.max(...zooms)
  const rows = rowsAt(models, zooms.indexOf(zoom) + 1, zoom)
  const placed: Placed[] = []
  let top = (height - heightOf(rows, zoom)) / 2 + gap * zoom
  for (const row of rows) {
    let left = (width - row.width) / 2 + gap * zoom
    const floorLine = top + row.height - nameHeight - slack * zoom
    for (const model of row.models) {
      const cell = cellWidth(model, zoom)
      // Where the origin should show, in metres from the middle of the view, x to the right and y up.
      const x = (left + (cell - model.width * zoom) / 2 - width / 2) / zoom - model.left
      const y = (height / 2 - floorLine) / zoom - model.bottom
      const spot = right
        .clone()
        .multiplyScalar(x)
        .addScaledVector(away, y / foreshortening)
        .round()
      placed.push({
        ...model,
        at: [spot.x, spot.y, 0],
        frame: { left, top, width: cell, height: row.height }
      })
      left += cell + gap * zoom
    }
    top += row.height + gap * zoom
  }
  return { zoom, placed }
}
