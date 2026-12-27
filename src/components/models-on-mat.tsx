import { OrthographicCamera } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Link } from '@tanstack/react-router'
import { memo, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Group, Vector3Tuple } from 'three'
import { FinishedSurface, Ground, Light } from '@/components/finished-surface.tsx'
import { UnfoldingRuler } from '@/components/folding-ruler.tsx'
import { LoadingCount } from '@/components/loading.tsx'
import { layOut, nameHeight, type PlacedHome, riseOf, type Size, towardsCamera } from '@/components/mat-layout.ts'
import { groundOf, type Home, type Storey, surfacesInHome } from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'

/** In three's frame, whose y axis is up, in metres: far enough away that the mat lies before it as far as it shows. */
const cameraPosition: Vector3Tuple = [towardsCamera.x * 1000, towardsCamera.z * 1000, -towardsCamera.y * 1000]

interface MatProps {
  readonly placed: PlacedHome[]
  /** How far it reaches from its middle, in millimetres. */
  readonly reach: number
}

/** The one mat, the Footprints of what stands below it cut out as on each Home's page. Kept while a Home is pointed at. */
const Mat = memo(({ placed, reach }: MatProps) => (
  <Ground
    surface={{
      term: 'groundLevel',
      corners: [
        [-reach, -reach, 0],
        [reach, -reach, 0],
        [reach, reach, 0],
        [-reach, reach, 0]
      ],
      holes: placed.flatMap(({ home, at }) =>
        groundOf(home)
          .flatMap(({ holes }) => holes)
          .map(hole => hole.map(([holeX, holeY]): Point3 => [holeX + at[0], holeY + at[1], 0]))
      )
    }}
  />
))

interface StoreySurfacesProps {
  readonly storey: Storey
}

/** Kept while a Home is pointed at, as making its geometry anew would cost frames of the rise. */
const StoreySurfaces = memo(({ storey }: StoreySurfacesProps) =>
  surfacesInHome(storey).map((surface, i) => <FinishedSurface key={i} surface={surface} />)
)

interface RisingProps {
  /** How far up its children come to stand, in millimetres. */
  readonly height: number
  readonly children: ReactNode
}

/** Moves its children to their height, or, where a person asks for reduced motion, has them jump there. */
const Rising = ({ height, children }: RisingProps) => {
  const group = useRef<Group>(null)
  const target = useRef(height)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    target.current = height
    invalidate()
  }, [height, invalidate])
  useFrame((_state, delta) => {
    if (!group.current) return
    const { position } = group.current
    const rest = target.current - position.z
    if (rest === 0) return
    if (Math.abs(rest) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) position.z = target.current
    else {
      // The canvas draws only on demand, so the first frame's delta counts the time it stood still too.
      position.z += rest * (1 - Math.exp(-9 * Math.min(delta, 0.05)))
      invalidate()
    }
  })
  return <group ref={group}>{children}</group>
}

interface NameBelowProps {
  readonly home: Home
}

/** The Home's Name below its model, and below that what its own page says where it has no Rooms to show. */
const NameBelow = ({ home: { name, storeys } }: NameBelowProps) => (
  <span className="flex flex-col items-center" style={{ height: nameHeight }}>
    <span className="max-w-full truncate rounded-md bg-(--ground-level) px-2 py-1 text-2xl leading-tight font-semibold group-hover:bg-ruler-yellow group-hover:text-ruler-print group-focus-visible:bg-ruler-yellow group-focus-visible:text-ruler-print max-md:text-lg">
      {name}
    </span>
    {storeys.every(({ rooms }) => rooms.length === 0) && (
      <span className="text-center text-xs leading-3.5 text-balance">
        <span className="bg-(--ground-level) box-decoration-clone px-1">
          {storeys.length === 0 ? m.noStoreys() : m.noHomeRooms()}
        </span>
      </span>
    )}
  </span>
)

interface ModelsOnMatProps {
  /** At least one, in the order in which they stand. */
  readonly homes: Home[]
}

/**
 * Every Home as its 3D model, empty, on one cutting mat that fills the space below the page's header, each a link to its
 * page over its model and its Name. The Storeys of one pointed at, or focused from the keyboard, rise off one another.
 * Until the models stand, as in the page the server renders, the ruler unfolds over a plain list of the links.
 */
export const ModelsOnMat = ({ homes }: ModelsOnMatProps) => {
  const page = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>()
  const [pointedAt, setPointedAt] = useState<string>()
  const [focused, setFocused] = useState<string>()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    if (page.current) observer.observe(page.current)
    return () => observer.disconnect()
  }, [])
  const layout = useMemo(() => size && layOut(homes, size), [homes, size])
  return (
    <div
      ref={page}
      // `openChrome` in `scripts/chrome.ts` waits for the models as long as it is busy.
      aria-busy={!layout}
      className={`relative min-h-0 flex-1 bg-(--ground-level) text-foreground on-mat ${layout ? 'overflow-hidden' : 'overflow-y-auto'}`}
    >
      {layout ? (
        // `flat` turns off tone mapping, which would shift the planned colours.
        <Canvas flat frameloop="demand" className="absolute! inset-0">
          {/* Not the canvas's own, which keeps the zoom it starts with when the page changes its size. */}
          <OrthographicCamera
            makeDefault
            position={cameraPosition}
            zoom={layout.zoom}
            near={1}
            far={2000}
            onUpdate={camera => camera.lookAt(0, 0, 0)}
          />
          <Light />
          <LoadingCount>
            <group rotation-x={-Math.PI / 2} scale={0.001}>
              <Mat placed={layout.placed} reach={layout.reach} />
              {layout.placed.map(({ home, base, at }) => (
                <group key={home.id} position={[...at, -base]}>
                  {home.storeys.map((storey, i) => (
                    <Rising key={storey.id} height={home.id === pointedAt || home.id === focused ? riseOf(i) : 0}>
                      <StoreySurfaces storey={storey} />
                    </Rising>
                  ))}
                </group>
              ))}
            </group>
          </LoadingCount>
        </Canvas>
      ) : (
        <div className="flex h-1/2 items-end justify-center">
          <UnfoldingRuler />
        </div>
      )}
      <ul
        className={
          layout
            ? undefined
            : 'flex flex-col items-center gap-2 p-8 text-center text-lg [&_a]:underline [&_a]:underline-offset-4'
        }
      >
        {homes.map((home, i) => (
          <li key={home.id} className={layout && 'absolute'} style={layout?.placed[i]?.frame}>
            <Link
              // It may have the focus since before the page hydrated, and keeps it as the models take the list's place.
              ref={link => {
                if (link?.matches(':focus-visible')) setFocused(home.id)
              }}
              to="/homes/$homeSlug"
              params={{ homeSlug: home.slug }}
              // Each move, as the pointer may lie on it since before the page hydrated.
              onPointerMove={() => setPointedAt(home.id)}
              onPointerLeave={() => setPointedAt(undefined)}
              onFocus={({ currentTarget }) => currentTarget.matches(':focus-visible') && setFocused(home.id)}
              onBlur={() => setFocused(undefined)}
              // Its Name's yellow shows the focus.
              className={layout && 'group flex size-full flex-col justify-end outline-none'}
            >
              {layout ? <NameBelow home={home} /> : home.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
