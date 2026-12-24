/* oxlint-disable -- PROTOTYPE, never merged */
// PROTOTYPE, throwaway (#331, #336): four ways to show a Floor's Finish, switched by `?floor=` in every 3D view, with
// `?boards=across` turning the boards and `?walls=` showing the Walls, the Ceiling and the Fixtures with a Finish too.
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three'
import type { Surface } from '@/domain/index.ts'

const floors = {
  colour: 'A: colour alone (today)',
  joints: 'B: joints drawn from the board size',
  tones: 'C: joints, each board its own tone',
  image: 'D: image (Poly Haven, CC0)',
  photoSoft: 'E1: joints, photo grain in the colour, soft',
  photo: 'E2: joints, photo grain in the colour, full',
  computed: 'F: joints, computed grain in the colour'
}
const walls = { grey: 'walls grey (today)', white: 'walls white', tiles: 'walls tiled 300 × 600' }
const boards = { along: 'boards along x', across: 'boards along y' }
const lights = { today: 'light today', even: 'light even, colours true' }

export interface Look {
  light: keyof typeof lights
  floor: keyof typeof floors
  walls: keyof typeof walls
  boards: keyof typeof boards
}

export const useLook = (): Look => {
  const search = useLocation().search as Partial<Look>
  return {
    floor: search.floor ?? 'colour',
    walls: search.walls ?? 'grey',
    boards: search.boards ?? 'along',
    light: search.light ?? 'even'
  }
}

const next = <T extends string>(options: Record<T, string>, current: T, step: number): T => {
  const keys = Object.keys(options) as T[]
  return keys[(keys.indexOf(current) + step + keys.length) % keys.length] as T
}

export const PrototypeSwitcher = ({ look }: { readonly look: Look }) => {
  const navigate = useNavigate()
  const set = (change: Partial<Look>) =>
    void navigate({ to: '.', search: ((previous: object) => ({ ...previous, ...change })) as never, replace: true })
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowLeft') set({ floor: next(floors, look.floor, -1) })
      if (key === 'ArrowRight') set({ floor: next(floors, look.floor, 1) })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 gap-3 rounded-full bg-black px-4 py-2 text-xs whitespace-nowrap text-white shadow-lg">
      <button type="button" onClick={() => set({ floor: next(floors, look.floor, -1) })}>
        ←
      </button>
      <span>{floors[look.floor]}</span>
      <button type="button" onClick={() => set({ floor: next(floors, look.floor, 1) })}>
        →
      </button>
      <button type="button" className="underline" onClick={() => set({ boards: next(boards, look.boards, 1) })}>
        {boards[look.boards]}
      </button>
      <button type="button" className="underline" onClick={() => set({ walls: next(walls, look.walls, 1) })}>
        {walls[look.walls]}
      </button>
      <button type="button" className="underline" onClick={() => set({ light: next(lights, look.light, 1) })}>
        {lights[look.light]}
      </button>
    </div>
  )
}

const tiled = (texture: Texture, width: number, height: number, isTurned = false): Texture => {
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  // The flat geometry's texture coordinates are millimetres in the surface's plane.
  texture.repeat.set(1 / width, 1 / height)
  if (isTurned) texture.rotation = Math.PI / 2
  return texture
}

/** Where each row of boards starts, as a share of a board's length. */
const starts = [0, 0.42, 0.79, 0.23, 0.6, 0.12, 0.5, 0.88]
/** How much lighter or darker each board is. */
const tones = [0, 0.05, -0.05, 0.02, -0.03, 0.06, -0.06, 0.03]

/** Rows of boards or tiles in the colour, white where the colour comes from the material, joints darker. */
const drawn = (length: number, width: number, isStaggered: boolean, hasTones: boolean, isTurned = false): Texture => {
  const rows = isStaggered ? starts.length : 1
  const scale = 2048 / length
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round(rows * width * scale)
  const context = canvas.getContext('2d')
  if (context) {
    const height = canvas.height / rows
    for (let row = 0; row < rows; row++) {
      const start = isStaggered ? (starts[row] ?? 0) * 2048 : 0
      const lightness = hasTones ? 93 + (tones[row] ?? 0) * 100 : 100
      context.fillStyle = `hsl(0 0% ${lightness}%)`
      context.fillRect(0, row * height, 2048, height)
      context.fillStyle = 'rgb(0 0 0 / 45%)'
      const joint = 3 * scale
      context.fillRect(0, row * height, 2048, joint)
      context.fillRect(start, row * height, joint, height)
    }
  }
  return tiled(new CanvasTexture(canvas), length, rows * width, isTurned)
}

const toLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
const toGamma = (value: number): number => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055)

/** How much brighter than its colour a board's lightest grain may be; the material's colour is scaled by it. */
const headroom = 2

/** A repeatable random number from 0 to 1. */
const randomFrom = (seed: number): (() => number) => {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

/** Boards with a grain of their own, whose mean leaves the material's colour as it is, and joints. */
const grained = (length: number, width: number, contrast: number, isPhoto: boolean, isTurned: boolean): Texture => {
  const rows = 16
  const scale = 2048 / length
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round(rows * width * scale)
  const height = canvas.height / rows
  const texture = tiled(new CanvasTexture(canvas), length, rows * width, isTurned)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return texture
  const startOf = (row: number) => (((row * 0.382 + (row % 3) * 0.07) % 1) * 2048) | 0
  const eachBoard = (draw: (row: number, random: () => number) => void) => {
    for (let row = 0; row < rows; row++)
      // A board runs over the tile's end, so it is drawn a second time one tile further back.
      for (const shift of [0, -2048]) {
        context.save()
        context.translate(startOf(row) + shift, row * height)
        context.beginPath()
        context.rect(0, 0, 2048, height)
        context.clip()
        draw(row, randomFrom(row * 7919 + 13))
        context.restore()
      }
  }
  const finish = () => {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const { data } = pixels
    const light = new Float32Array(data.length / 4)
    let sum = 0
    for (let i = 0; i < light.length; i++) {
      light[i] = toLinear((data[i * 4 + 1] ?? 0) / 255)
      sum += light[i] ?? 0
    }
    const mean = sum / light.length
    for (let i = 0; i < light.length; i++) {
      const value = toGamma(Math.min(1, ((light[i] ?? 0) / mean) ** contrast / headroom)) * 255
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value
    }
    context.putImageData(pixels, 0, 0)
    context.fillStyle = 'rgb(0 0 0 / 40%)'
    const joint = 3 * scale
    for (let row = 0; row < rows; row++) {
      context.fillRect(0, row * height, 2048, joint)
      context.fillRect(startOf(row), row * height, joint, height)
    }
    texture.needsUpdate = true
  }
  if (isPhoto) {
    context.fillStyle = '#888888'
    context.fillRect(0, 0, canvas.width, canvas.height)
    const image = new Image()
    image.onload = () => {
      const size = 1830 * scale
      eachBoard((_row, random) => {
        // The photo's grain runs up, so it is turned to run along the board, each board showing another part of it.
        context.translate(-random() * size, -random() * (size - height))
        context.rotate(Math.PI / 2)
        for (const step of [0, 1, 2]) context.drawImage(image, 0, -size * (step + 1), size, size)
      })
      finish()
    }
    image.src = '/prototype/oak_veneer_01.jpg'
  } else {
    eachBoard((_row, random) => {
      context.fillStyle = '#b0b0b0'
      context.fillRect(0, 0, 2048, height)
      const phase = random() * 7
      const bend = height * (0.05 + random() * 0.2)
      for (let i = 0; i < 90; i++) {
        const y = random() * height * 1.4 - height * 0.2
        const isDark = random() < 0.6
        context.strokeStyle = isDark ? `rgb(40 40 40 / ${random() * 30}%)` : `rgb(255 255 255 / ${random() * 25}%)`
        context.lineWidth = 0.6 + random() * 3
        const from = random() * 1600
        const to = from + 200 + random() * 1800
        context.beginPath()
        for (let x = from; x <= to; x += 32)
          context.lineTo(x, y + bend * Math.sin(phase + x / 340) * (0.4 + y / height) * 0.6)
        context.stroke()
      }
    })
    finish()
  }
  return texture
}

const cache = new Map<string, Texture>()
const cached = (key: string, make: () => Texture): Texture => {
  const texture = cache.get(key) ?? make()
  cache.set(key, texture)
  return texture
}

export interface SurfaceLook {
  colour?: string | number | Color
  map?: Texture
}

/** The colour and texture the surface shows in place of its term's colour. */
export const lookOf = (surface: Surface, look: Look): SurfaceLook => {
  const { colour, term } = surface
  if (term === 'floor' && colour !== undefined) {
    const isTurned = look.boards === 'across'
    if (look.floor === 'joints' || look.floor === 'tones')
      return {
        colour,
        map: cached(`${look.floor} ${look.boards}`, () => drawn(2200, 180, true, look.floor === 'tones', isTurned))
      }
    if (look.floor === 'photo' || look.floor === 'photoSoft' || look.floor === 'computed')
      return {
        colour: new Color(colour).multiplyScalar(headroom),
        map: cached(`${look.floor} ${look.boards}`, () =>
          grained(2200, 180, look.floor === 'photoSoft' ? 0.55 : 1, look.floor !== 'computed', isTurned)
        )
      }
    if (look.floor === 'image')
      return {
        colour: '#ffffff',
        map: cached(`image ${look.boards}`, () =>
          tiled(new TextureLoader().load('/prototype/laminate_floor_02.jpg'), 1700, 1700, isTurned)
        )
      }
  }
  if (look.walls !== 'grey' && (term === 'wall' || term === 'ceiling' || term === 'fixture')) {
    const map = term === 'wall' && look.walls === 'tiles' ? cached('tiles', () => drawn(600, 300, false, false)) : null
    return { colour: '#ffffff', ...(map && { map }) }
  }
  return colour === undefined ? {} : { colour }
}
