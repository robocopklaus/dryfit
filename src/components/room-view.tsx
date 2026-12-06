import { Edges, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Box3, Matrix4, Shape, Vector2, Vector3 } from 'three'
import type { Surface } from '@/domain/index.ts'

interface RoomViewProps {
  readonly surfaces: Surface[]
}

interface FlatSurface {
  /** The surface's corners in its own plane. */
  shape: Shape
  /** Places the shape's plane in the Room, its front facing the Room's inside. */
  matrix: Matrix4
}

const colours: Record<Surface['term'], string> = { floor: '#bdbdbd', wall: '#e5e5e5', ceiling: '#d1d1d1' }
const fieldOfView = 50

/**
 * The surface flattened onto its plane. The plane's axes are chosen so its normal points the way the corners run
 * counterclockwise, which is the side three draws as the front.
 */
const toFlat = ({ corners }: Surface): FlatSurface => {
  const points = corners.map(([x, y, z]) => new Vector3(x, y, z))
  // Newell's method, which also holds for a polygon with a reflex corner.
  const normal = points
    .reduce((sum, point, i) => {
      const next = points[(i + 1) % points.length] ?? point
      return sum.add(
        new Vector3(
          (point.y - next.y) * (point.z + next.z),
          (point.z - next.z) * (point.x + next.x),
          (point.x - next.x) * (point.y + next.y)
        )
      )
    }, new Vector3())
    .normalize()
  const u = new Vector3(0, 0, 1).cross(normal)
  // A level surface has no horizontal line across its normal, so any horizontal axis will do.
  if (u.lengthSq() < 1e-9) u.set(1, 0, 0)
  u.normalize()
  const v = new Vector3().crossVectors(normal, u)
  const offset = points[0]?.dot(normal) ?? 0
  return {
    shape: new Shape(points.map(point => new Vector2(point.dot(u), point.dot(v)))),
    matrix: new Matrix4().makeBasis(u, v, normal).setPosition(normal.clone().multiplyScalar(offset))
  }
}

/**
 * The Room's surfaces in 3D, drawn from the inside only, so the Walls and the Ceiling facing the camera drop away. The
 * Room's millimetres become metres and its z axis three's up axis; the camera orbits the Room's centre from a distance
 * that fits the whole Room.
 */
export const RoomView = ({ surfaces }: RoomViewProps) => {
  const bounds = new Box3().setFromPoints(surfaces.flatMap(({ corners }) => corners.map(c => new Vector3(...c))))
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
          const { shape, matrix } = toFlat(surface)
          return (
            <mesh key={i} matrix={matrix} matrixAutoUpdate={false}>
              <shapeGeometry args={[shape]} />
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
