import { Edges } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { type ReactNode, Suspense } from 'react'
import { ImageLoader, Matrix4, Path, Shape, type Texture, Vector2, Vector3 } from 'three'
import { grainUrl, laidTextureOf, matTextureOf } from '@/components/laid-texture.ts'
import { Loading } from '@/components/loading.tsx'
import type { LaidInPlace, Surface } from '@/domain/index.ts'
import { cutHoles, normalOf, type Point, type Point3, type PolygonWithHoles } from '@/lib/geometry/index.ts'

interface FlatShape {
  /** The polygon in its own plane, its holes cut out. */
  shapes: Shape[]
  /** Places the shape's plane in space. */
  matrix: Matrix4
}

/** The stylesheet's tokens the 3D views draw with, beside a Product's or a Finish's own colour, each named in kebab case there. */
type ColourToken = Surface['term'] | 'groundLevelLines' | 'edge' | 'neutral' | 'conflict'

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
export const FinishedSurface = ({ surface }: FinishedSurfaceProps) => {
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

/**
 * The ground as the cutting mat. No edge lays it, so its texture coordinates, and the mat's lines, are the x and y it is
 * given in.
 */
export const Ground = ({ surface }: FinishedSurfaceProps) => (
  <SurfaceMesh surface={surface} map={matTextureOf(tokenColour('groundLevel'), tokenColour('groundLevelLines'))} />
)

/** The light in every 3D view. */
export const Light = () => (
  <>
    {/* Most of it, so a surface facing down, such as a Ceiling, shows close to its own colour too. */}
    <ambientLight intensity={2.3} />
    <directionalLight position={[4, 10, 7]} intensity={0.95} />
  </>
)
