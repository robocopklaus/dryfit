import { Html, Line } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { DoubleSide } from 'three'
import type { Distance } from '@/domain/index.ts'
import { type Point3, segmentLength } from '@/lib/geometry/index.ts'
import { lengthText, newMetreFormat } from './-plan-label.tsx'
import { ticksOf } from './-plan-ruler.tsx'
import { tokenColour } from '../-surfaces-view.tsx'

/** How broad a ruler on the Floor is, in millimetres. */
const breadth = 120

interface FloorRulerProps {
  readonly distance: Distance
  readonly metreFormat: Intl.NumberFormat
}

/** A Distance as a length of yellow ruler lying on the Floor, its middle along the Distance, over all that stands there. */
const FloorRuler = ({ distance: { from, to, isUnmeasured }, metreFormat }: FloorRulerProps) => {
  const container = useThree(({ gl }) => gl.domElement.parentElement)
  const length = segmentLength([from, to])
  const [left, right] = [breadth / 2, -breadth / 2]
  const outline: Point3[] = [
    [0, left, 0],
    [length, left, 0],
    [length, right, 0],
    [0, right, 0]
  ]
  const ticks = ticksOf(length).flatMap(({ mark, isLong }): Point3[] => [
    [mark, left, 0],
    [mark, left - (isLong ? 0.6 : 0.3) * breadth, 0]
  ])
  return (
    <group position={[...from, 0]} rotation-z={Math.atan2(to[1] - from[1], to[0] - from[0])}>
      {/* Transparent, as three draws what is so last. */}
      <mesh position={[length / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[length, breadth]} />
        <meshBasicMaterial color={tokenColour('rulerYellow')} side={DoubleSide} depthTest={false} transparent />
      </mesh>
      <Line
        segments
        points={[...outline.flatMap((corner, i): Point3[] => [corner, outline[(i + 1) % 4] ?? corner]), ...ticks]}
        color={tokenColour('rulerPrint')}
        lineWidth={1}
        depthTest={false}
        transparent
        renderOrder={2}
      />
      {container && (
        <Html
          position={[length / 2, 0, 0]}
          center
          zIndexRange={[0, 0]}
          // A click on it goes to what lies beneath.
          className="pointer-events-none"
          // Without one, drei moves the length to another element once the page's first view takes input, and may lose its
          // text on the way.
          portal={{ current: container }}
        >
          <span
            aria-hidden
            className="rounded-sm bg-ruler-yellow px-0.5 text-xs font-medium whitespace-nowrap text-ruler-print tabular-nums"
          >
            {lengthText([from, to], metreFormat, isUnmeasured)}
          </span>
        </Html>
      )}
    </group>
  )
}

interface FloorRulersProps {
  /** The Distances of the Piece picked. */
  readonly distances: Distance[]
}

/** The rulers a Room's Plan shows a Piece's Distances with, in 3D. */
export const FloorRulers = ({ distances }: FloorRulersProps) => {
  const metreFormat = newMetreFormat()
  return distances.map((distance, i) => <FloorRuler key={i} distance={distance} metreFormat={metreFormat} />)
}
