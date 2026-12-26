import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import type { LaidWith } from '@/domain/index.ts'

/**
 * The wood grain the boards show: `oak_veneer_01` from Poly Haven (https://polyhaven.com/a/oak_veneer_01), licensed CC0,
 * a veneer without joints whose grain runs up, at 1024 × 1024 px, compressed further.
 */
export { default as grainUrl } from './-oak-veneer.jpg'

/** How wide and high the veneer in the grain's image is in reality, in millimetres. */
const grainSize = 1830
/** How strongly the grain shows: the power its brightness, as a ratio to its mean, is taken to. */
const grainContrast = 0.55
/** How wide a joint is, in millimetres. */
const jointWidth = 3
/** No side of a drawn image is longer, in pixels, whatever is laid: every browser with WebGL 2 can draw one this large. */
const longestSide = 2048

const contextOf = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The browser gives no 2D canvas to draw a Finish on.')
  return context
}

/** The canvas repeated over a surface whose texture coordinates are millimetres, given how long and wide it is in reality. */
const repeating = (canvas: HTMLCanvasElement, length: number, width: number): Texture => {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1 / length, 1 / width)
  // The canvas's first row is the one at the edge.
  texture.flipY = false
  // As sharp at a flat angle as the graphics card can: three lowers it to that.
  texture.anisotropy = 16
  return texture
}

/** The grain in the colour, which stays its colour on average, as only the ratio of its brightness to its mean counts. */
const grainIn = (grain: HTMLImageElement, colour: string): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = grain.naturalWidth
  canvas.height = grain.naturalHeight
  const context = contextOf(canvas)
  context.drawImage(grain, 0, 0)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = pixels
  const linear = Array.from({ length: 256 }, (_, value) => new Color().setRGB(value / 255, 0, 0, SRGBColorSpace).r)
  const channelAt = (i: number): number => linear[data[i] ?? 0] ?? 0
  // Relative luminance, by the weights sRGB defines.
  const brightness = Float32Array.from(
    { length: data.length / 4 },
    (_, i) => 0.2126 * channelAt(i * 4) + 0.7152 * channelAt(i * 4 + 1) + 0.0722 * channelAt(i * 4 + 2)
  )
  const mean = brightness.reduce((sum, value) => sum + value, 0) / brightness.length
  // Linear, as three keeps every colour.
  const base = new Color(colour)
  const shaded = new Color()
  for (const [i, value] of brightness.entries()) {
    const { r, g, b } = shaded
      .copy(base)
      .multiplyScalar((value / mean) ** grainContrast)
      .convertLinearToSRGB()
    // The array clamps what is brighter than white.
    data.set([r * 255, g * 255, b * 255], i * 4)
  }
  context.putImageData(pixels, 0, 0)
  return canvas
}

/** The part after the decimal point, which spreads the multiples of an irrational number evenly from 0 to 1. */
const fractionOf = (value: number): number => value % 1

/** How many boards the image holds along a row, and how many rows, before both repeat; of tiles it holds one. */
const boardsPerRow = 2
const boardRows = 16

/** Where the row's first board starts, as a share of its length: the first row's at the edge, no two neighbours' alike. */
const rowStart = (row: number): number => fractionOf(row * 0.382 + (row % 3) * 0.07)

/**
 * An image of the boards or tiles to repeat over a surface whose texture coordinates are millimetres, along a row and
 * across the rows. Boards show the grain, each another part of it.
 */
const drawnTexture = ({ kind, length, width }: LaidWith, colour: string, grain?: HTMLImageElement): Texture => {
  const [columns, rows] = kind === 'boards' ? [boardsPerRow, boardRows] : [1, 1]
  const [imageLength, imageWidth] = [columns * length, rows * width]
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(longestSide, imageLength)
  canvas.height = Math.min(longestSide, imageWidth)
  const context = contextOf(canvas)
  // From here on in millimetres.
  context.scale(canvas.width / imageLength, canvas.height / imageWidth)
  context.fillStyle = colour
  context.fillRect(0, 0, imageLength, imageWidth)
  // The last board of each row is drawn once more before its first, as a row that starts late begins with its end.
  const units = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns + 1 }, (_board, i) => ({
      x: (i - 1 + rowStart(row)) * length,
      y: row * width,
      index: row * columns + ((i + columns - 1) % columns)
    }))
  ).flat()
  if (grain) {
    const pattern = context.createPattern(grainIn(grain, colour), 'repeat')
    // The image's grain runs up, so it is turned to run along the boards.
    pattern?.setTransform(new DOMMatrix().rotate(90).scale(grainSize / grain.naturalWidth))
    context.fillStyle = pattern ?? colour
    for (const { x, y, index } of units) {
      const [fromX, fromY] = [fractionOf(index * 0.7549) * grainSize, fractionOf(index * 0.5698) * grainSize]
      context.save()
      context.translate(x - fromX, y - fromY)
      context.fillRect(fromX, fromY, length, width)
      context.restore()
    }
  }
  // Filled at once, so the joints do not darken each other where they meet.
  context.fillStyle = 'rgb(0 0 0 / 40%)'
  context.beginPath()
  for (const { x, y } of units) {
    context.rect(x, y, length, jointWidth)
    context.rect(x, y, jointWidth, width)
  }
  context.fill()
  return repeating(canvas, imageLength, imageWidth)
}

/** Each texture drawn so far, as a Home's surfaces share few Finishes and an image takes megabytes. */
const drawnTextures = new Map<string, Texture>()

/** The texture of the key, drawn when it is first asked for. */
const drawnOnce = (key: string, draw: () => Texture): Texture => {
  const texture = drawnTextures.get(key) ?? draw()
  drawnTextures.set(key, texture)
  return texture
}

/** What `drawnTexture` draws, once for each size and colour: boards are given the loaded grain, tiles none. */
export const laidTextureOf = (laidWith: LaidWith, colour: string, grain?: HTMLImageElement): Texture => {
  const { kind, length, width } = laidWith
  return drawnOnce([kind, length, width, colour].join(' '), () => drawnTexture(laidWith, colour, grain))
}

/** How far the mat's lines lie apart, in millimetres. */
const matLinesApart = 1000
/** How wide a line of the mat is, in millimetres: about a pixel where a whole Home fits the view. */
const matLineWidth = 20

/** The cutting mat in the colour, its lines through the origin of the surface's texture coordinates. */
export const matTextureOf = (colour: string, lineColour: string): Texture =>
  drawnOnce(['mat', colour, lineColour].join(' '), () => {
    const canvas = document.createElement('canvas')
    // One pixel a millimetre.
    canvas.width = canvas.height = matLinesApart
    const context = contextOf(canvas)
    context.fillStyle = colour
    context.fillRect(0, 0, matLinesApart, matLinesApart)
    context.strokeStyle = lineColour
    // Half of each line falls outside the canvas, where the canvas repeated beside it draws it.
    context.lineWidth = matLineWidth
    context.strokeRect(0, 0, matLinesApart, matLinesApart)
    return repeating(canvas, matLinesApart, matLinesApart)
  })
