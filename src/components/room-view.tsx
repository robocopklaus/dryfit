import { Edges, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { booleanOpDWithPolyTree, ClipType, FillRule, type PathD, type PolyPathD, PolyTreeD } from 'clipper2-ts'
import { Box3, Matrix4, Path, Shape, Vector2, Vector3 } from 'three'
import type { Surface } from '@/domain/index.ts'
import { normalOf, type Point3 } from '@/lib/geometry/index.ts'

interface RoomViewProps {
  readonly surfaces: Surface[]
}

interface FlatSurface {
  /** The surface in its own plane, its holes cut out. */
  shapes: Shape[]
  /** Places the shape's plane in the Room, its front facing the Room's inside. */
  matrix: Matrix4
}

const colours: Record<Surface['term'], string> = { floor: '#bdbdbd', wall: '#e5e5e5', ceiling: '#d1d1d1' }
const fieldOfView = 50

const toPath = (points: Vector2[]): PathD => points.map(({ x, y }) => ({ x, y }))
const toPoints = (path: PathD | null): Vector2[] => (path ?? []).map(({ x, y }) => new Vector2(x, y))
const childrenOf = (node: PolyPathD): PolyPathD[] => Array.from({ length: node.count }, (_, i) => node.child(i))

/** The shapes below the node of a cut: outlines and holes alternate down its tree, so an outline in a hole is a shape of its own. */
const shapesIn = (node: PolyPathD): Shape[] =>
  childrenOf(node).flatMap(outlineNode => {
    const shape = new Shape(toPoints(outlineNode.poly))
    shape.holes = childrenOf(outlineNode).map(holeNode => new Path(toPoints(holeNode.poly)))
    return [shape, ...childrenOf(outlineNode).flatMap(shapesIn)]
  })

/**
 * The shapes the outline leaves once the holes are cut out. Cutting them out first turns a hole that reaches beyond
 * the outline, as the Tolerance allows, into a notch: three triangulates such a hole wrongly.
 */
const shapesOf = (outline: Vector2[], holes: Vector2[][]): Shape[] => {
  const tree = new PolyTreeD()
  // To a tenth of a millimetre.
  booleanOpDWithPolyTree(ClipType.Difference, [toPath(outline)], holes.map(toPath), tree, FillRule.NonZero, 1)
  return shapesIn(tree)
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
  const inPlane = (polygon: Point3[]): Vector2[] =>
    polygon.map(corner => new Vector3(...corner)).map(point => new Vector2(point.dot(u), point.dot(v)))
  return {
    shapes: shapesOf(inPlane(corners), holes.map(inPlane)),
    matrix: new Matrix4().makeBasis(u, v, normal).setPosition(normal.clone().multiplyScalar(offset))
  }
}

/**
 * The Room's surfaces in 3D, drawn from the inside only, so the Walls and the Ceiling facing the camera drop away. The
 * Room's millimetres become metres and its z axis three's up axis; the camera orbits the Room's centre from a distance
 * that fits the whole Room.
 */
export const RoomView = ({ surfaces }: RoomViewProps) => {
  const bounds = new Box3().setFromPoints(
    surfaces.flatMap(({ corners }) => corners.map(corner => new Vector3(...corner)))
  )
  const [x, y, z] = bounds.getCenter(new Vector3()).divideScalar(1000).toArray()
  const centre = new Vector3(x, z, -y)
  const radius = bounds.getSize(new Vector3()).length() / 2000
  const distance = radius / Math.sin(((fieldOfView / 2) * Math.PI) / 180)
  const camera = centre.clone().add(new Vector3(0.6, 0.8, 1).normalize().multiplyScalar(distance))
  return (
    <Canvas camera={{ position: camera, fov: fieldOfView, near: 0.01, far: 1000 }}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 10, 7]} intensity={2.5} />
      <group rotation-x={-Math.PI / 2} scale={0.001}>
        {surfaces.map((surface, i) => {
          const { shapes, matrix } = toFlat(surface)
          return (
            <mesh key={i} matrix={matrix} matrixAutoUpdate={false}>
              <shapeGeometry args={[shapes]} />
              {/* Pushed back a little, so the edges on top of it do not flicker. */}
              <meshStandardMaterial
                color={colours[surface.term]}
                polygonOffset
                polygonOffsetFactor={1}
                polygonOffsetUnits={1}
              />
              <Edges color="#262626" />
            </mesh>
          )
        })}
      </group>
      <OrbitControls target={centre} makeDefault />
    </Canvas>
  )
}
