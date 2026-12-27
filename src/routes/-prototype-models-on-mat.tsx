// PROTOTYPE, throwaway: variants C and D, every Home as its 3D model on one cutting mat, in one scene. The camera is
// parallel, so every Home shows to the same scale wherever it stands, and looks the way the Home page's does.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ClientOnly, Link } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Group, OrthographicCamera, Vector3, type Vector3Tuple } from 'three'
import { UnfoldingRuler } from '@/components/folding-ruler.tsx'
import { boxesInHome, groundOf, type Home, type Surface, surfacesInHome } from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
// oxlint-disable dryfit/colocated-import -- a prototype
import { LoadingCount } from './homes.$homeSlug/-loading.tsx'
import { Pieces } from './homes.$homeSlug/-pieces.tsx'
import { FinishedSurface, Ground } from './homes.$homeSlug/-surfaces-view.tsx'
// oxlint-enable dryfit/colocated-import

/** In the Homes' frame, z up, as every vector here: from the mat to the camera, as on the Home page. */
const towardsCamera = new Vector3(0.6, -1, 0.8).normalize()
const right = new Vector3(0, 0, 1).cross(towardsCamera).normalize()
const up = towardsCamera.clone().cross(right)
/** Along the mat, away from the camera. */
const away = new Vector3(0, 0, 1).cross(right).normalize()
/** How much of a step along the mat, away from the camera, shows on screen. */
const foreshortening = away.dot(up)

/** Between two Homes and around them, in metres on screen. */
const gap = 1.5
/** Kept for a Home's Name below it, in pixels. */
const nameHeight = 56
/** How far the Storeys of the Home pointed at rise off one another, in metres. */
const rise = 1.6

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

const modelOf = (home: Home): Model => {
  const base = home.groundLevel ?? home.storeys[0]?.elevation ?? 0
  const corners = home.storeys
    .flatMap(surfacesInHome)
    .flatMap(({ corners: points }) => points)
    .map(([x, y, z]) => new Vector3(x, y, Math.max(z - base, 0)).divideScalar(1000))
  if (corners.length === 0) return { home, base, left: 0, bottom: 0, width: 6, height: 1 }
  const xs = corners.map(corner => corner.dot(right))
  const ys = corners.map(corner => corner.dot(up))
  const [left, bottom] = [Math.min(...xs), Math.min(...ys)]
  return { home, base, left, bottom, width: Math.max(...xs) - left, height: Math.max(...ys) - bottom }
}

interface Size {
  readonly width: number
  readonly height: number
}

interface Frame extends Size {
  readonly left: number
  readonly top: number
}

interface Placed extends Model {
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

/** The Homes in rows, in as many columns as show them largest. */
const layOut = (models: Model[], width: number, height: number): Layout => {
  const options = models.map((_, i) => {
    const columns = i + 1
    const rows = Array.from({ length: Math.ceil(models.length / columns) }, (_row, k) =>
      models.slice(k * columns, (k + 1) * columns)
    )
    const rowWidths = rows.map(row => row.reduce((sum, model) => sum + model.width + gap, gap))
    const contentHeight = rows.reduce((sum, row) => sum + Math.max(...row.map(model => model.height)) + gap, gap)
    const zoom = Math.min(width / Math.max(...rowWidths), (height - rows.length * nameHeight) / contentHeight, 60)
    return { rows, rowWidths, contentHeight, zoom }
  })
  const best = options.reduce((a, b) => (b.zoom > a.zoom ? b : a))
  const { zoom, rows } = best
  const placed: Placed[] = []
  let top = (height / zoom - best.contentHeight - (rows.length * nameHeight) / zoom) / 2 + gap
  for (const [k, row] of rows.entries()) {
    const rowHeight = Math.max(...row.map(model => model.height))
    let left = (width / zoom - (best.rowWidths[k] ?? 0)) / 2 + gap
    for (const model of row) {
      // Where the origin should show, from the middle of the view, x to the right and y up.
      const x = left - model.left - width / zoom / 2
      const y = height / zoom / 2 - (top + rowHeight) - model.bottom
      const spot = right
        .clone()
        .multiplyScalar(x)
        .addScaledVector(away, y / foreshortening)
        .round()
      const [shownX, shownY] = [spot.dot(right), spot.dot(up)]
      const frameTop = height / 2 - (shownY + model.bottom + model.height) * zoom
      placed.push({
        ...model,
        at: [spot.x, spot.y, 0],
        frame: {
          left: (shownX + model.left) * zoom + width / 2,
          top: frameTop,
          width: model.width * zoom,
          // Down to one line for the row, wherever whole metres put the Home.
          height: (top + rowHeight) * zoom + nameHeight - frameTop
        }
      })
      left += model.width + gap
    }
    top += rowHeight + gap + nameHeight / zoom
  }
  return { zoom, placed }
}

interface CameraProps {
  readonly zoom: number
}

const Camera = ({ zoom }: CameraProps) => {
  const camera = useThree(state => state.camera)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    camera.position.copy(towardsCamera).multiplyScalar(300)
    camera.up.set(0, 0, 1)
    camera.lookAt(0, 0, 0)
    // oxlint-disable-next-line react/immutability -- how three takes it
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, zoom])
  return null
}

/** The mat as far as any page reaches, with the Footprints of what lies underground cut out of it. */
const matUnder = (placed: Placed[]): Surface => ({
  term: 'groundLevel',
  corners: [
    [-150_000, -150_000, 0],
    [150_000, -150_000, 0],
    [150_000, 150_000, 0],
    [-150_000, 150_000, 0]
  ],
  holes: placed.flatMap(({ home, at: [x, y] }) =>
    groundOf(home).flatMap(({ holes }) =>
      holes.map(hole => hole.map(([a, b]): Point3 => [a + x * 1000, b + y * 1000, 0]))
    )
  )
})

interface HomeModelProps {
  readonly model: Placed
  readonly isFurnished: boolean
  readonly isPointedAt: boolean
}

const HomeModel = ({ model: { home, base, at }, isFurnished, isPointedAt }: HomeModelProps) => {
  const storeys = useRef<(Group | null)[]>([])
  const invalidate = useThree(state => state.invalidate)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a frame for each change
  useEffect(() => invalidate(), [invalidate, isPointedAt])
  useFrame((_, delta) => {
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const [i, storey] of storeys.current.entries()) {
      if (!storey) continue
      const target = isPointedAt ? i * rise * 1000 : 0
      const rest = target - storey.position.z
      if (Math.abs(rest) < 1) storey.position.z = target
      else {
        storey.position.z += isStill ? rest : rest * (1 - Math.exp(-Math.min(delta, 0.05) * 9))
        invalidate()
      }
    }
  })
  return (
    <group position={at}>
      <group scale={0.001} position-z={-base / 1000}>
        {home.storeys.map((storey, i) => (
          <group
            key={storey.id}
            ref={group => {
              storeys.current[i] = group
            }}
          >
            {surfacesInHome(storey).map((surface, j) => (
              <FinishedSurface key={j} surface={surface} />
            ))}
            {isFurnished && <Pieces homeSlug={home.slug} boxes={boxesInHome(storey, home.products)} />}
          </group>
        ))}
      </group>
    </group>
  )
}

interface ModelsOnMatProps {
  readonly homes: Home[]
  readonly isFurnished: boolean
}

export const ModelsOnMat = ({ homes, isFurnished }: ModelsOnMatProps) => {
  const page = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>()
  const [pointedAt, setPointedAt] = useState<string>()
  useLayoutEffect(() => {
    if (!page.current) return undefined
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(page.current)
    return () => observer.disconnect()
  }, [])
  const models = useMemo(() => homes.map(modelOf), [homes])
  const layout = useMemo(() => size && layOut(models, size.width, size.height), [models, size])
  return (
    <div ref={page} className="relative min-h-0 flex-1 overflow-hidden bg-(--ground-level) text-foreground on-mat">
      <ClientOnly
        fallback={
          <div aria-busy="true" className="absolute inset-0 grid place-items-center">
            <UnfoldingRuler />
          </div>
        }
      >
        {layout && (
          <Canvas flat orthographic frameloop="demand" camera={{ near: 1, far: 1000 }} className="absolute! inset-0">
            <ambientLight intensity={2.3} />
            <directionalLight position={[4, -7, 10]} intensity={0.95} />
            <Camera zoom={layout.zoom} />
            <LoadingCount>
              <group scale={0.001}>
                <Ground surface={matUnder(layout.placed)} />
              </group>
              {layout.placed.map(model => (
                <HomeModel
                  key={model.home.id}
                  model={model}
                  isFurnished={isFurnished}
                  isPointedAt={pointedAt === model.home.id}
                />
              ))}
            </LoadingCount>
          </Canvas>
        )}
      </ClientOnly>
      <ul className={layout ? undefined : 'invisible'}>
        {homes.map((home, i) => (
          <li key={home.id} className="absolute" style={layout?.placed[i]?.frame}>
            <Link
              to="/homes/$homeSlug"
              params={{ homeSlug: home.slug }}
              onPointerEnter={() => setPointedAt(home.id)}
              onPointerLeave={() => setPointedAt(undefined)}
              onFocus={() => setPointedAt(home.id)}
              onBlur={() => setPointedAt(undefined)}
              className="group flex size-full flex-col items-center justify-end outline-none"
            >
              <span className="rounded-md bg-(--ground-level) px-2 py-1 text-2xl leading-none font-semibold whitespace-nowrap group-hover:bg-ruler-yellow group-hover:text-ruler-print group-focus-visible:bg-ruler-yellow group-focus-visible:text-ruler-print">
                {home.name}
              </span>
              {home.storeys.every(({ rooms }) => rooms.length === 0) && (
                <span className="bg-(--ground-level) px-2 text-sm whitespace-nowrap">{m.noHomeRooms()}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
