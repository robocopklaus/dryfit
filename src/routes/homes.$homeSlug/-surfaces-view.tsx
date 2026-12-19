import { Edges, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { ClientOnly } from '@tanstack/react-router'
import { RotateCcw } from 'lucide-react'
import { type ComponentRef, type ReactNode, useRef } from 'react'
import { Box3, Matrix4, Path, Shape, Vector2, Vector3 } from 'three'
import { Button } from '@/components/ui/button.tsx'
import type { Surface } from '@/domain/index.ts'
import { cutHoles, normalOf, type Point, type Point3, type PolygonWithHoles } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { ViewControls } from './-view-controls.tsx'

interface SurfacesViewProps {
  readonly surfaces: Surface[]
  /**
   * The surfaces the camera fits and orbits the centre of, by default those drawn: framing more of them, such as a whole
   * Home's, keeps the camera in place while some are hidden.
   */
  readonly framed?: Surface[]
  /** Drawn in the surfaces' frame: millimetres, x and y as in the Footprint and z up. */
  readonly children?: ReactNode
  /** PROTOTYPE: switches laid over the view, beside its camera reset. */
  readonly controls?: ReactNode
}

interface FlatSurface {
  /** The surface in its own plane, its holes cut out. */
  shapes: Shape[]
  /** Places the shape's plane in space, its front facing the inside of the surface's Room. */
  matrix: Matrix4
}

/** The stylesheet's tokens the 3D views draw with, beside a Product's own colour, each named in kebab case there. */
type ColourToken = Surface['term'] | 'edge' | 'neutral' | 'conflict'

/**
 * A colour token's value in the stylesheet, read as a 3D view draws, so changing it there changes the view. It reads the
 * page's style, so only a component under the `Canvas`, which renders in the browser alone, calls it.
 */
export const tokenColour = (token: ColourToken): string =>
  getComputedStyle(document.documentElement)
    .getPropertyValue(`--${token.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`)
    .trim()

/**
 * How far each surface is pushed back, so the edges on top of it do not flicker: the Floor further, so a Fixture's
 * outline on it does not either, and the ground further still, so a Floor at the Ground level shows over it.
 */
const offsets: Partial<Record<Surface['term'], number>> = { floor: 2, groundLevel: 3 }
const fieldOfView = 50

const toVectors = (polygon: Point[]): Vector2[] => polygon.map(([x, y]) => new Vector2(x, y))

/** A polygon with holes as a shape three can triangulate. */
const toShape = ({ outline, holes }: PolygonWithHoles): Shape => {
  const shape = new Shape(toVectors(outline))
  shape.holes = holes.map(hole => new Path(toVectors(hole)))
  return shape
}

/**
 * The surface flattened onto its plane. The plane's axes are chosen so its normal points the way the corners run
 * counterclockwise, which is the side three draws as the front.
 */
const toFlat = ({ corners, holes }: Surface): FlatSurface => {
  const points = corners.map(corner => new Vector3(...corner))
  const normal = new Vector3(...normalOf(corners)).normalize()
  // The plane's axes u and v, with u × v = normal.
  const u = new Vector3(0, 0, 1).cross(normal)
  // A level surface has no horizontal line across its normal, so any horizontal axis will do.
  if (u.lengthSq() < 1e-9) u.set(1, 0, 0)
  u.normalize()
  const v = new Vector3().crossVectors(normal, u)
  const offset = points[0]?.dot(normal) ?? 0
  const inPlane = (polygon: Point3[]): Point[] =>
    polygon.map(corner => new Vector3(...corner)).map((point): Point => [point.dot(u), point.dot(v)])
  return {
    // Cutting the holes out first turns one that reaches beyond the surface, as the Tolerance allows, into a notch:
    // three triangulates such a hole wrongly. A surface without area, whose plane is unknown, is left out.
    shapes: cutHoles(inPlane(corners), holes.map(inPlane)).map(toShape),
    matrix: new Matrix4().makeBasis(u, v, normal).setPosition(normal.clone().multiplyScalar(offset))
  }
}

interface SurfaceMeshProps {
  readonly surface: Surface
}

const SurfaceMesh = ({ surface }: SurfaceMeshProps) => {
  const { shapes, matrix } = toFlat(surface)
  const offset = offsets[surface.term] ?? 1
  return (
    <mesh matrix={matrix} matrixAutoUpdate={false}>
      <shapeGeometry args={[shapes]} />
      <meshStandardMaterial
        color={tokenColour(surface.term)}
        polygonOffset
        polygonOffsetFactor={offset}
        polygonOffsetUnits={offset}
      />
      <Edges color={tokenColour('edge')} />
    </mesh>
  )
}

/**
 * Surfaces in 3D, such as a Room's or all of a Storey's or a Home's, each drawn from the inside of its Room only, so the
 * Walls and the Ceilings facing the camera drop away. Millimetres become metres and the z axis three's up axis; the
 * camera orbits the centre of the framed surfaces from a distance that fits them all. It fills the whole page behind the
 * page's heading.
 */
export const SurfacesView = ({ surfaces, framed = surfaces, children, controls }: SurfacesViewProps) => {
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null)
  const bounds = new Box3().setFromPoints(
    framed.flatMap(({ corners }) => corners.map(corner => new Vector3(...corner)))
  )
  const [x, y, z] = bounds.getCenter(new Vector3()).divideScalar(1000).toArray()
  const centre = new Vector3(x, z, -y)
  const radius = bounds.getSize(new Vector3()).length() / 2000
  const distance = radius / Math.sin(((fieldOfView / 2) * Math.PI) / 180)
  const camera = centre.clone().add(new Vector3(0.6, 0.8, 1).normalize().multiplyScalar(distance))
  return (
    <div className="absolute inset-0">
      <ClientOnly>
        <Canvas camera={{ position: camera, fov: fieldOfView, near: 0.01, far: 1000 }}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[4, 10, 7]} intensity={2.5} />
          <group rotation-x={-Math.PI / 2} scale={0.001}>
            {surfaces.map((surface, i) => (
              <SurfaceMesh key={i} surface={surface} />
            ))}
            {children}
          </group>
          {/* A tuple, not the Vector3: R3F compares an object prop by reference and copies it in whenever it changes, so
              each render's new Vector3 would pull the orbit target back after a pan; a tuple stays unchanged as long as
              its numbers do. */}
          <OrbitControls ref={orbit} target={centre.toArray()} makeDefault />
        </Canvas>
      </ClientOnly>
      <ViewControls
        end={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={m.resetView()}
            title={m.resetView()}
            className="bg-background/90 shadow-sm backdrop-blur"
            onClick={() => orbit.current?.reset()}
          >
            <RotateCcw />
          </Button>
        }
      >
        {controls}
      </ViewControls>
    </div>
  )
}
