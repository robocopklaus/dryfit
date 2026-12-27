// PROTOTYPE, throwaway: variants C and D, every Home as its 3D model on one cutting mat, in one scene. The camera is
// parallel, so every Home shows to the same scale wherever it stands, and looks the way the Home page's does.
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Link } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Group, OrthographicCamera } from 'three'
import { UnfoldingRuler } from '@/components/folding-ruler.tsx'
import { boxesInHome, groundOf, type Home, type Surface, surfacesInHome } from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { layOut, modelOf, nameHeight, type Placed, rise, type Size, towardsCamera } from './-prototype-mat-layout.ts'
// oxlint-disable dryfit/colocated-import -- a prototype
import { LoadingCount } from './homes.$homeSlug/-loading.tsx'
import { Pieces } from './homes.$homeSlug/-pieces.tsx'
import { FinishedSurface, Ground } from './homes.$homeSlug/-surfaces-view.tsx'
// oxlint-enable dryfit/colocated-import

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
  const layout = useMemo(() => size && layOut(models, size), [models, size])
  return (
    <div
      ref={page}
      aria-busy={!layout}
      className="relative min-h-0 flex-1 overflow-hidden bg-(--ground-level) text-foreground on-mat"
    >
      {layout ? (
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
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          <UnfoldingRuler />
        </div>
      )}
      {/* Below the ruler until the models stand, so the Homes can be opened from what the server renders. */}
      <ul className={layout ? undefined : 'absolute inset-x-0 top-[60%] flex flex-col items-center gap-2'}>
        {homes.map((home, i) => (
          <li key={home.id} className={layout ? 'absolute' : 'max-w-full'} style={layout?.placed[i]?.frame}>
            <Link
              to="/homes/$homeSlug"
              params={{ homeSlug: home.slug }}
              onPointerEnter={() => setPointedAt(home.id)}
              onPointerLeave={() => setPointedAt(undefined)}
              onFocus={() => setPointedAt(home.id)}
              onBlur={() => setPointedAt(undefined)}
              className="group flex size-full flex-col justify-end outline-none"
            >
              <span className="flex flex-col items-center" style={layout && { height: nameHeight }}>
                <span className="max-w-full truncate rounded-md bg-(--ground-level) px-2 py-1 text-2xl leading-tight font-semibold group-hover:bg-ruler-yellow group-hover:text-ruler-print group-focus-visible:bg-ruler-yellow group-focus-visible:text-ruler-print max-md:text-lg">
                  {home.name}
                </span>
                {layout && home.storeys.every(({ rooms }) => rooms.length === 0) && (
                  <span className="bg-(--ground-level) px-2 text-sm whitespace-nowrap">
                    {home.storeys.length === 0 ? m.noStoreys() : m.noHomeRooms()}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
