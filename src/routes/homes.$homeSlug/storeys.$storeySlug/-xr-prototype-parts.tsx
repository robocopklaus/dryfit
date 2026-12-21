// PROTOTYPE, throw away: the parts the mixed reality prototype draws, and its Alignment's math. Not production code:
// German text inline, no tests. It answers how controlling a Room in mixed reality on a Quest 3 feels.
import { Line, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import { type Group, Vector3, type Vector3Tuple } from 'three'
import type { PieceBox, SavedProduct } from '@/domain/index.ts'
import type { Point } from '@/lib/geometry/index.ts'
import { Pieces } from '../-pieces.tsx'

export type Variant = 'A' | 'B' | 'C'

/** The Room empty, at index 0, or one of its Furnishings, each with its Pieces' boxes. */
export interface XrFurnishing {
  slug: string | undefined
  name: string
  boxes: PieceBox<SavedProduct>[]
}

/** Where the Room lies in the real one: its Footprint's origin at `position`, turned by `angle` about the vertical. */
export interface Alignment {
  position: Vector3Tuple
  angle: number
  /** The touched distance less the Footprint's, in metres. */
  deviation: number
}

const up = new Vector3(0, 1, 0)

/** A Footprint corner in three's frame, in metres: x stays, y runs against three's z. */
const flat = ([x, y]: Point): [number, number] => [x / 1000, -y / 1000]

/** The direction of a horizontal vector, as three turns it about its y axis. */
const angleOf = (dx: number, dz: number): number => Math.atan2(-dz, dx)

/**
 * Lays the Footprint's corners `i` and `j` onto the two touches: the midpoints coincide, so a touch's error splits
 * between both corners, the directions agree, and the lower touch is the Floor. It never scales.
 */
export const alignmentOf = (footprint: Point[], [i, j]: [number, number], [first, second]: Vector3[]): Alignment => {
  const [xi, zi] = flat(footprint[i] ?? [0, 0])
  const [xj, zj] = flat(footprint[j] ?? [0, 0])
  const a = first ?? new Vector3()
  const b = second ?? new Vector3()
  const angle = angleOf(b.x - a.x, b.z - a.z) - angleOf(xj - xi, zj - zi)
  const middle = new Vector3((xi + xj) / 2, 0, (zi + zj) / 2).applyAxisAngle(up, angle)
  return {
    position: [(a.x + b.x) / 2 - middle.x, Math.min(a.y, b.y), (a.z + b.z) / 2 - middle.z],
    angle,
    deviation: Math.hypot(b.x - a.x, b.z - a.z) - Math.hypot(xj - xi, zj - zi)
  }
}

/** Every ordered pair of corners as far apart as the touches, within 15 cm, the closest first. */
export const candidatesOf = (footprint: Point[], [first, second]: Vector3[]): [number, number][] => {
  const touched = first && second ? Math.hypot(second.x - first.x, second.z - first.z) : 0
  return footprint
    .flatMap(([xi, yi], i) =>
      footprint.map(([xj, yj], j) => ({
        pair: [i, j] as [number, number],
        off: Math.abs(Math.hypot(xj - xi, yj - yi) / 1000 - touched)
      }))
    )
    .filter(({ pair: [i, j], off }) => i !== j && off < 0.15)
    .toSorted((a, b) => a.off - b.off)
    .map(({ pair }) => pair)
}

/** The ends of the Footprint's longest edge. */
export const longestEdgeOf = (footprint: Point[]): [number, number] => {
  const lengths = footprint.map(([x, y], i) => {
    const [nx, ny] = footprint[(i + 1) % footprint.length] ?? [x, y]
    return Math.hypot(nx - x, ny - y)
  })
  const i = lengths.indexOf(Math.max(...lengths))
  return [i, (i + 1) % footprint.length]
}

/** "+1,2 cm", with "≈" before it for an Unmeasured Footprint. */
export const deviationText = (deviation: number, isMeasured: boolean): string =>
  `${isMeasured ? '' : '≈ '}${deviation >= 0 ? '+' : '−'}${Math.abs(deviation * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} cm`

interface AlignedProps {
  readonly alignment: Alignment
  readonly children: ReactNode
}

/** Draws its children, in the Footprint's frame in millimetres with z up, where the Alignment lays the Room. */
export const Aligned = ({ alignment: { position, angle }, children }: AlignedProps) => (
  <group position={position} rotation={[0, angle, 0]}>
    <group rotation-x={-Math.PI / 2} scale={0.001}>
      {children}
    </group>
  </group>
)

interface FootprintLineProps {
  readonly footprint: Point[]
  readonly color: string
}

/** The Footprint as a line 2 mm above the Floor. */
export const FootprintLine = ({ footprint, color }: FootprintLineProps) => (
  <Line
    points={[...footprint, footprint[0] ?? [0, 0]].map(([x, y]): Vector3Tuple => [x, y, 2])}
    color={color}
    lineWidth={3}
  />
)

interface AlignedRoomProps {
  readonly alignment: Alignment
  readonly footprint: Point[]
  readonly homeSlug: string
  readonly boxes: PieceBox<SavedProduct>[]
}

export const AlignedRoom = ({ alignment, footprint, homeSlug, boxes }: AlignedRoomProps) => (
  <Aligned alignment={alignment}>
    <FootprintLine footprint={footprint} color="#22d3ee" />
    <Pieces homeSlug={homeSlug} boxes={boxes} />
  </Aligned>
)

interface SignProps {
  readonly text: string
  readonly size?: number
  readonly position?: Vector3Tuple
  readonly maxWidth?: number
}

/** Text with a dark edge, legible over any passthrough. */
export const Sign = ({ text, size = 0.012, position, maxWidth = 0.3 }: SignProps) => (
  <Text
    position={position}
    fontSize={size}
    maxWidth={maxWidth}
    color="white"
    outlineWidth={size / 8}
    outlineColor="black"
    anchorX="center"
    anchorY="bottom"
  >
    {text}
  </Text>
)

interface CardProps {
  readonly text: string
}

/** The tutorial: text on a dark card. */
export const Card = ({ text }: CardProps) => (
  <group>
    <mesh position={[0, 0, -0.005]}>
      <planeGeometry args={[0.62, 0.42]} />
      <meshBasicMaterial color="#111827" transparent opacity={0.85} />
    </mesh>
    <Text fontSize={0.024} maxWidth={0.56} color="white" anchorX="center" anchorY="middle" lineHeight={1.35}>
      {text}
    </Text>
  </group>
)

interface FollowProps {
  /** Ahead of the eyes and below them, in metres. */
  readonly ahead: number
  readonly below: number
  /** Whether it keeps following, or stays where it was first placed. */
  readonly isFollowing: boolean
  readonly children: ReactNode
}

/** Holds its children in front of the eyes, facing them, lagging a little behind the head. */
export const Follow = ({ ahead, below, isFollowing, children }: FollowProps) => {
  const group = useRef<Group>(null)
  const isPlaced = useRef(false)
  useFrame(({ camera }) => {
    if (!group.current || (isPlaced.current && !isFollowing)) return
    const eyes = camera.getWorldPosition(new Vector3())
    const forward = camera.getWorldDirection(new Vector3()).setY(0).normalize()
    const target = eyes
      .clone()
      .addScaledVector(forward, ahead)
      .setY(eyes.y - below)
    group.current.position.lerp(target, isPlaced.current ? 0.08 : 1)
    group.current.lookAt(eyes.x, group.current.position.y, eyes.z)
    isPlaced.current = true
  })
  return <group ref={group}>{children}</group>
}

interface MiniFootprintProps {
  readonly footprint: Point[]
  /** The corner to touch next, red; touched ones green. */
  readonly next: number | undefined
  readonly touched: number[]
}

/** The Footprint 12 cm across, lying tilted towards the face, its corners marked. */
export const MiniFootprint = ({ footprint, next, touched }: MiniFootprintProps) => {
  const xs = footprint.map(([x]) => x)
  const ys = footprint.map(([, y]) => y)
  const scale = 0.12 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1)
  const [cx, cy] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2]
  const points = footprint.map(([x, y]): Vector3Tuple => [(x - cx) * scale, (y - cy) * scale, 0])
  return (
    <group rotation-x={-Math.PI / 3}>
      <Line points={[...points, points[0] ?? [0, 0, 0]]} color="white" lineWidth={2} />
      {points.map((point, i) => (
        <mesh key={i} position={point}>
          <sphereGeometry args={[i === next ? 0.007 : 0.004]} />
          <meshBasicMaterial color={i === next ? 'red' : touched.includes(i) ? 'lime' : 'gray'} />
        </mesh>
      ))}
    </group>
  )
}
