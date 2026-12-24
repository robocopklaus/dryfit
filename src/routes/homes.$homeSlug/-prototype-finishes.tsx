/* oxlint-disable -- PROTOTYPE, never merged */
// PROTOTYPE, throwaway (#331, #336): four ways to show a Floor's Finish, switched by `?floor=` in every 3D view, with
// `?boards=across` turning the boards and `?walls=` showing the Walls, the Ceiling and the Fixtures with a Finish too.
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from 'three'
import type { Surface } from '@/domain/index.ts'

const floors = {
  colour: 'A: colour alone (today)',
  joints: 'B: joints drawn from the board size',
  tones: 'C: joints, each board its own tone',
  image: 'D: image (Poly Haven, CC0)'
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
    light: search.light ?? 'today'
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

const cache = new Map<string, Texture>()
const cached = (key: string, make: () => Texture): Texture => {
  const texture = cache.get(key) ?? make()
  cache.set(key, texture)
  return texture
}

export interface SurfaceLook {
  colour?: string | number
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
