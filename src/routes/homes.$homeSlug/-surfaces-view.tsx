import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { ClientOnly } from '@tanstack/react-router'
import { type ComponentRef, type ReactNode, useLayoutEffect, useRef } from 'react'
import { Box3, Vector3, type Vector3Tuple } from 'three'
import { FinishedSurface, Ground, Light } from '@/components/finished-surface.tsx'
import { UnfoldingRuler } from '@/components/folding-ruler.tsx'
import { LoadingCount } from '@/components/loading.tsx'
import type { Surface } from '@/domain/index.ts'

interface SurfacesViewProps {
  readonly surfaces: Surface[]
  /**
   * The surfaces the camera fits and orbits the centre of, by default those drawn: framing more of them, such as a whole
   * Home's, keeps the camera in place while some are hidden.
   */
  readonly framed?: Surface[]
  /** Drawn in the surfaces' frame: millimetres, x and y as in the Footprint and z up. */
  readonly children?: ReactNode
}

/** The vertical field of view, in degrees. */
const fieldOfView = 50
/** Half the vertical field of view, in radians. */
const halfFieldOfView = ((fieldOfView / 2) * Math.PI) / 180

interface OrbitProps {
  /**
   * The centre of the framed surfaces in three's frame, in metres. A tuple, not a Vector3: R3F compares an object prop
   * by reference and copies it in whenever it changes, so each render's new Vector3 would pull the orbit target back
   * after a pan; a tuple stays unchanged as long as its numbers do.
   */
  readonly centre: Vector3Tuple
}

/**
 * Lets the user orbit, pan and zoom around the centre of the framed surfaces, and keeps them fitted into the smaller of
 * the view's two fields of view as its size changes. The camera starts as far away as fits them into the vertical one;
 * on a view taller than wide, whose horizontal one is the smaller, it moves away along its line to the orbit's target,
 * so a pan or orbit the user made stays, and back when the view turns wider again.
 */
const Orbit = ({ centre }: OrbitProps) => {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camera = useThree(state => state.camera)
  const aspect = useThree(({ size }) => size.width / size.height)
  // Half the smaller field of view: the horizontal is the one the aspect ratio gives.
  const halfAngle = Math.min(halfFieldOfView, Math.atan(aspect * Math.tan(halfFieldOfView)))
  // Half the field of view the camera's distance fits the framed surfaces into.
  const fittedAngle = useRef(halfFieldOfView)
  useLayoutEffect(() => {
    const target = controls.current?.target
    // Left alone when the fit stays, so a view wider than tall keeps the camera exactly where it starts.
    if (!target || halfAngle === fittedAngle.current) return
    // The distance that fits a sphere into a field of view goes as one over the sine of its half.
    camera.position
      .sub(target)
      .multiplyScalar(Math.sin(fittedAngle.current) / Math.sin(halfAngle))
      .add(target)
    fittedAngle.current = halfAngle
  }, [camera, halfAngle])
  return <OrbitControls ref={controls} target={centre} makeDefault />
}

/**
 * Surfaces in 3D, such as a Room's or all of a Storey's or a Home's, each drawn from the inside of its Room only, so the
 * Walls and the Ceilings facing the camera drop away. Millimetres become metres and the z axis three's up axis; the
 * camera orbits the centre of the framed surfaces from a distance that fits them all into the view. It fills the whole
 * space below the page's header, behind what the page shows in its top left corner.
 */
export const SurfacesView = ({ surfaces, framed = surfaces, children }: SurfacesViewProps) => {
  const bounds = new Box3().setFromPoints(
    framed.flatMap(({ corners }) => corners.map(corner => new Vector3(...corner)))
  )
  const [x, y, z] = bounds.getCenter(new Vector3()).divideScalar(1000).toArray()
  const centre = new Vector3(x, z, -y)
  const radius = bounds.getSize(new Vector3()).length() / 2000
  const distance = radius / Math.sin(halfFieldOfView)
  const camera = centre.clone().add(new Vector3(0.6, 0.8, 1).normalize().multiplyScalar(distance))
  return (
    <div className="absolute inset-0 bg-backdrop">
      {/* `openChrome` in `scripts/chrome.ts` waits for the view as long as it is busy. */}
      <ClientOnly
        fallback={
          <div aria-busy="true" className="absolute inset-0 grid place-items-center">
            <UnfoldingRuler />
          </div>
        }
      >
        {/* `flat` turns off tone mapping, which would shift the planned colours. */}
        <Canvas flat camera={{ position: camera, fov: fieldOfView, near: 0.01, far: 1000 }}>
          <Light />
          <LoadingCount>
            <group rotation-x={-Math.PI / 2} scale={0.001}>
              {surfaces.map((surface, i) =>
                surface.term === 'groundLevel' ? (
                  <Ground key={i} surface={surface} />
                ) : (
                  <FinishedSurface key={i} surface={surface} />
                )
              )}
              {children}
            </group>
          </LoadingCount>
          <Orbit centre={centre.toArray()} />
        </Canvas>
      </ClientOnly>
    </div>
  )
}
