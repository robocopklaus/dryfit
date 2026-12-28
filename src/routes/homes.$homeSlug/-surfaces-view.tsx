import { Edges, OrbitControls } from '@react-three/drei'
import { Canvas, useLoader, useThree } from '@react-three/fiber'
import { ClientOnly } from '@tanstack/react-router'
import { type ComponentRef, type DOMAttributes, type ReactNode, Suspense, useLayoutEffect, useRef } from 'react'
import { Box3, ImageLoader, Matrix4, Path, Shape, type Texture, Vector2, Vector3, type Vector3Tuple } from 'three'
import { UnfoldingRuler } from '@/components/folding-ruler.tsx'
import type { LaidInPlace, Surface } from '@/domain/index.ts'
import { cutHoles, normalOf, type Point, type Point3, type PolygonWithHoles } from '@/lib/geometry/index.ts'
import { grainUrl, laidTextureOf, matTextureOf } from './-laid-texture.ts'
import { Loading, LoadingCount } from './-loading.tsx'

interface SurfacesViewProps {
  readonly surfaces: Surface[]
  /**
   * The surfaces the camera fits and orbits the centre of, by default those drawn. A Home's page passes its Rooms'
   * alone, as the ground reaches beyond them.
   */
  readonly framed?: Surface[]
  /** Takes a click on no Piece, whether on a surface or beside them all. */
  readonly onClickBeside?: () => void
  /** Drawn in the surfaces' frame: millimetres, x and y as in the Footprint and z up. */
  readonly children?: ReactNode
}

interface FlatShape {
  /** The polygon in its own plane, its holes cut out. */
  shapes: Shape[]
  /** Places the shape's plane in space. */
  matrix: Matrix4
}

/** The stylesheet's tokens the 3D views draw with, beside a Product's or a Finish's own colour, each named in kebab case there. */
type ColourToken = Surface['term'] | 'groundLevelLines' | 'edge' | 'neutral' | 'conflict' | 'rulerYellow' | 'rulerPrint'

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
/** The vertical field of view, in degrees. */
const fieldOfView = 50
/** Half the vertical field of view, in radians. */
const halfFieldOfView = ((fieldOfView / 2) * Math.PI) / 180

const toVectors = (polygon: Point[]): Vector2[] => polygon.map(([x, y]) => new Vector2(x, y))

/** A polygon with holes as a shape three can triangulate. */
const toShape = ({ outline, holes }: PolygonWithHoles): Shape => {
  const shape = new Shape(toVectors(outline))
  shape.holes.push(...holes.map(hole => new Path(toVectors(hole))))
  return shape
}

/**
 * The polygon in space flattened onto its plane. The plane's axes are chosen so its normal points the way the corners run
 * counterclockwise, which is the side three draws as the front. Laid from an edge, they start at its first corner, one
 * axis parallel to it and the other running into a level polygon or up a plumb one.
 */
const toFlat = ({ outline, holes }: PolygonWithHoles<Point3>, edge?: LaidInPlace['edge']): FlatShape => {
  const points = outline.map(corner => new Vector3(...corner))
  const normal = new Vector3(...normalOf(outline)).normalize()
  // The plane's axes u and v, with u × v = normal.
  const u = new Vector3(0, 0, 1).cross(normal)
  const [start, end] = edge?.map(corner => new Vector3(...corner)) ?? []
  // A level polygon has no horizontal line across its normal, so without an edge any horizontal axis will do.
  if (u.lengthSq() < 1e-9) {
    if (start && end) u.subVectors(end, start)
    else u.set(1, 0, 0)
  }
  u.normalize()
  const v = new Vector3().crossVectors(normal, u)
  const origin = start ?? normal.clone().multiplyScalar(points[0]?.dot(normal) ?? 0)
  const inPlane = (polygon: Point3[]): Point[] =>
    polygon.map(corner => new Vector3(...corner).sub(origin)).map((point): Point => [point.dot(u), point.dot(v)])
  return {
    // Cutting the holes out first turns one that reaches beyond the outline, as the Tolerance allows, into a notch:
    // three triangulates such a hole wrongly. A polygon without area, whose plane is unknown, is left out.
    shapes: cutHoles(inPlane(outline), holes.map(inPlane)).map(toShape),
    matrix: new Matrix4().makeBasis(u, v, normal).setPosition(origin)
  }
}

interface FlatMeshProps {
  readonly polygon: PolygonWithHoles<Point3>
  /** The edge its texture is laid from, if it has one. */
  readonly edge?: LaidInPlace['edge']
  /** Its material and what is drawn along it, such as its edges. */
  readonly children: ReactNode
}

/** A flat polygon in space, drawn from its front alone. Its texture coordinates are millimetres in its plane. */
export const FlatMesh = ({ polygon, edge, children }: FlatMeshProps) => {
  const { shapes, matrix } = toFlat(polygon, edge)
  return (
    <mesh matrix={matrix} matrixAutoUpdate={false}>
      <shapeGeometry args={[shapes]} />
      {children}
    </mesh>
  )
}

interface FinishedSurfaceProps {
  readonly surface: Surface
}

interface SurfaceMeshProps extends FinishedSurfaceProps {
  /** What the surface is laid with, in its colour. */
  readonly map?: Texture
}

const SurfaceMesh = ({ surface, map }: SurfaceMeshProps) => {
  const offset = offsets[surface.term] ?? 1
  return (
    <FlatMesh polygon={{ outline: surface.corners, holes: surface.holes }} edge={surface.laidWith?.edge}>
      <meshStandardMaterial
        // Made anew when it gains or loses a texture, as three compiles its shader for one or none.
        key={map ? 'laid' : 'plain'}
        map={map}
        color={map ? 'white' : (surface.colour ?? tokenColour(surface.term))}
        polygonOffset
        polygonOffsetFactor={offset}
        polygonOffsetUnits={offset}
      />
      <Edges color={tokenColour('edge')} />
    </FlatMesh>
  )
}

interface BoardedSurfaceProps extends FinishedSurfaceProps {
  readonly laidWith: LaidInPlace
  readonly colour: string
}

/** A surface laid with boards, which suspends while their grain loads. */
const BoardedSurface = ({ surface, laidWith, colour }: BoardedSurfaceProps) => {
  const grain = useLoader(ImageLoader, grainUrl)
  return <SurfaceMesh surface={surface} map={laidTextureOf(laidWith, colour, grain)} />
}

/** A surface as its Finish says, one laid with boards in the colour alone until their grain has loaded. */
const FinishedSurface = ({ surface }: FinishedSurfaceProps) => {
  const { laidWith, colour } = surface
  if (!laidWith || colour === undefined) return <SurfaceMesh surface={surface} />
  if (laidWith.kind === 'tiles') return <SurfaceMesh surface={surface} map={laidTextureOf(laidWith, colour)} />
  return (
    <Suspense
      fallback={
        <Loading>
          <SurfaceMesh surface={surface} />
        </Loading>
      }
    >
      <BoardedSurface surface={surface} laidWith={laidWith} colour={colour} />
    </Suspense>
  )
}

/** The ground as the cutting mat. No edge lays it, so its texture coordinates, and the mat's lines, are the Home's x and y. */
const Ground = ({ surface }: FinishedSurfaceProps) => (
  <SurfaceMesh surface={surface} map={matTextureOf(tokenColour('groundLevel'), tokenColour('groundLevelLines'))} />
)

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

/** How far the pointer may move on screen between press and release, in pixels, for a click: a finger never holds still. */
const clickReach = 5

/**
 * Keeps the click the browser sends after a drag from what the 3D view draws, also where the drag ends at its start:
 * handlers for the element around the view.
 */
const useDragWithoutClick = (): Pick<
  DOMAttributes<HTMLElement>,
  'onPointerDownCapture' | 'onPointerMoveCapture' | 'onClickCapture'
> => {
  const press = useRef({ x: 0, y: 0, isDrag: false })
  return {
    onPointerDownCapture: ({ clientX, clientY }) => {
      press.current = { x: clientX, y: clientY, isDrag: false }
    },
    onPointerMoveCapture: ({ clientX, clientY }) => {
      const { x, y } = press.current
      if (Math.hypot(clientX - x, clientY - y) > clickReach) press.current.isDrag = true
    },
    onClickCapture: event => {
      if (press.current.isDrag) event.stopPropagation()
    }
  }
}

/**
 * Surfaces in 3D, such as a Room's or all of a Storey's or a Home's, each drawn from the inside of its Room only, so the
 * Walls and the Ceilings facing the camera drop away. Millimetres become metres and the z axis three's up axis; the
 * camera orbits the centre of the framed surfaces from a distance that fits them all into the view. It fills the whole
 * space below the page's header.
 */
export const SurfacesView = ({ surfaces, framed = surfaces, onClickBeside, children }: SurfacesViewProps) => {
  const dragWithoutClick = useDragWithoutClick()
  const bounds = new Box3().setFromPoints(
    framed.flatMap(({ corners }) => corners.map(corner => new Vector3(...corner)))
  )
  const [x, y, z] = bounds.getCenter(new Vector3()).divideScalar(1000).toArray()
  const centre = new Vector3(x, z, -y)
  const radius = bounds.getSize(new Vector3()).length() / 2000
  const distance = radius / Math.sin(halfFieldOfView)
  const camera = centre.clone().add(new Vector3(0.6, 0.8, 1).normalize().multiplyScalar(distance))
  return (
    <div className="absolute inset-0 bg-backdrop" {...dragWithoutClick}>
      {/* `openChrome` in `scripts/chrome.ts` waits for the view as long as it is busy. */}
      <ClientOnly
        fallback={
          <div aria-busy="true" className="absolute inset-0 grid place-items-center">
            <UnfoldingRuler />
          </div>
        }
      >
        {/* `flat` turns off tone mapping, which would shift the planned colours. */}
        <Canvas
          flat
          camera={{ position: camera, fov: fieldOfView, near: 0.01, far: 1000 }}
          onPointerMissed={onClickBeside}
        >
          {/* Mostly ambient, so a surface facing down, such as a Ceiling, shows close to its own colour too. */}
          <ambientLight intensity={2.3} />
          <directionalLight position={[4, 10, 7]} intensity={0.95} />
          <LoadingCount>
            <group rotation-x={-Math.PI / 2} scale={0.001}>
              {/* A surface in front of a Piece, such as a chimney's, keeps the click and the pointer from it. */}
              <group
                onClick={
                  onClickBeside &&
                  (event => {
                    event.stopPropagation()
                    onClickBeside()
                  })
                }
                onPointerOver={onClickBeside && (event => event.stopPropagation())}
              >
                {surfaces.map((surface, i) =>
                  surface.term === 'groundLevel' ? (
                    <Ground key={i} surface={surface} />
                  ) : (
                    <FinishedSurface key={i} surface={surface} />
                  )
                )}
              </group>
              {children}
            </group>
          </LoadingCount>
          <Orbit centre={centre.toArray()} />
        </Canvas>
      </ClientOnly>
    </div>
  )
}
