// PROTOTYPE, throw away: one mixed reality session of the prototype, its three ways of controlling it side by side.
// Not production code: German text inline, no tests, no error handling beyond what keeps it running.
import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useXR, useXRInputSourceState } from '@react-three/xr'
import { useRef, useState } from 'react'
import { type Group, type Mesh, Vector3 } from 'three'
import type { Point } from '@/lib/geometry/index.ts'
import {
  Aligned,
  type Alignment,
  AlignedRoom,
  alignmentOf,
  candidatesOf,
  Card,
  deviationText,
  Follow,
  FootprintLine,
  longestEdgeOf,
  MiniFootprint,
  Sign,
  type Variant,
  type XrFurnishing
} from './-xr-prototype-parts.tsx'

type Phase = 'touching' | 'choosing' | 'aligned'

interface XrSessionProps {
  readonly variant: Variant
  readonly footprint: Point[]
  readonly isFootprintMeasured: boolean
  readonly furnishings: XrFurnishing[]
  readonly homeSlug: string
  readonly initialIndex: number
  /** Variant B's corners, chosen on the page. */
  readonly presetCorners: [number, number]
  readonly onFurnishing: (index: number) => void
}

const help = 'B/Y: diese Hilfe · A: neu antippen · Meta-Knopf: verlassen\n\nTrigger schließt die Hilfe.'

const tutorials: Record<Variant, string> = {
  A: `So geht's (Prototyp A)\n\n1. Über deiner linken Hand schwebt der Grundriss. Die rote Ecke mit dem roten Punkt an der Spitze des rechten Controllers am Boden antippen und den Trigger ziehen, dann die nächste rote Ecke. Zugestellt? A zeigt eine andere.\n2. Thumbstick links/rechts wechselt die Furnishing.\n${help}`,
  B: `So geht's (Prototyp B)\n\n1. Die zwei auf der Seite gewählten Ecken, erst 1, dann 2, mit dem roten Punkt an der Spitze des rechten Controllers am Boden antippen, jeweils Trigger ziehen.\n2. Trigger rechts: nächste Furnishing, Trigger links: vorige. Ihr Name schwebt über der Raummitte.\n${help}`,
  C: `So geht's (Prototyp C)\n\n1. Zwei beliebige Ecken des Raums mit dem roten Punkt an der Spitze des rechten Controllers am Boden antippen, jeweils Trigger.\n2. Thumbstick links/rechts, bis die orange Linie auf den Wänden liegt; Trigger bestätigt.\n3. Danach wechselt der Thumbstick die Furnishing.\n${help}`
}

export const XrSession = ({
  variant,
  footprint,
  isFootprintMeasured,
  furnishings,
  homeSlug,
  initialIndex,
  presetCorners,
  onFurnishing
}: XrSessionProps) => {
  const [defaultFirst] = longestEdgeOf(footprint)
  const [phase, setPhase] = useState<Phase>('touching')
  const [isTutorialOpen, setIsTutorialOpen] = useState(true)
  const [tutorialKey, setTutorialKey] = useState(0)
  const [touches, setTouches] = useState<Vector3[]>([])
  const [touchedCorners, setTouchedCorners] = useState<number[]>([])
  const [next, setNext] = useState(defaultFirst)
  const [candidates, setCandidates] = useState<[number, number][]>([])
  const [candidate, setCandidate] = useState(0)
  const [alignment, setAlignment] = useState<Alignment>()
  const [furnishing, setFurnishing] = useState(initialIndex)
  const [message, setMessage] = useState('')
  const tip = useRef<Mesh>(null)
  const leftHold = useRef<Group>(null)
  const down = useRef(new Set<string>())
  const left = useXRInputSourceState('controller', 'left')
  const right = useXRInputSourceState('controller', 'right')
  const session = useXR(state => state.session)

  /** The corner after `corner`, passing over the one touched first. */
  const after = (corner: number): number => {
    const following = (corner + 1) % footprint.length
    return following === touchedCorners[0] ? (following + 1) % footprint.length : following
  }
  const restart = (text: string) => {
    setPhase('touching')
    setTouches([])
    setTouchedCorners([])
    setNext(defaultFirst)
    setAlignment(undefined)
    setMessage(text)
  }
  const showFurnishing = (index: number) => {
    const wrapped = (index + furnishings.length) % furnishings.length
    setFurnishing(wrapped)
    onFurnishing(wrapped)
    setMessage(`Gezeigt: ${furnishings[wrapped]?.name}`)
  }
  const align = (pair: [number, number], points: Vector3[]) => {
    const made = alignmentOf(footprint, pair, points)
    setAlignment(made)
    setPhase('aligned')
    setMessage(Math.abs(made.deviation) >= 0.02 ? 'Ungenau: 2 cm oder mehr daneben. A: neu antippen' : 'Eingemessen')
  }
  const touch = (point: Vector3) => {
    const [first] = touches
    if (!first) {
      setTouches([point])
      if (variant === 'A') {
        setTouchedCorners([next])
        setNext((next + 1) % footprint.length)
      }
      setMessage('Ecke 1 angetippt')
      return
    }
    const points = [first, point]
    setTouches(points)
    if (variant === 'A') return align([touchedCorners[0] ?? 0, next], points)
    if (variant === 'B') return align(presetCorners, points)
    const found = candidatesOf(footprint, points)
    if (found.length === 0) return restart('Keine zwei Ecken so weit auseinander. Nochmal antippen.')
    setCandidates(found)
    setCandidate(0)
    setPhase('choosing')
    setMessage(`${found.length} mögliche Lagen`)
  }

  useFrame(({ gl }, _, frame: XRFrame | undefined) => {
    const space = gl.xr.getReferenceSpace()
    if (!frame || !space) return
    const tipPose = right && frame.getPose(right.inputSource.targetRaySpace, space)
    const tipPoint =
      tipPose && new Vector3(tipPose.transform.position.x, tipPose.transform.position.y, tipPose.transform.position.z)
    if (tip.current) {
      tip.current.visible = Boolean(tipPoint) && phase !== 'aligned'
      if (tipPoint) tip.current.position.copy(tipPoint)
    }
    const gripSpace = left?.inputSource.gripSpace
    const gripPose = gripSpace && frame.getPose(gripSpace, space)
    if (leftHold.current && gripPose) {
      leftHold.current.matrix.fromArray(gripPose.transform.matrix)
      leftHold.current.matrixWorldNeedsUpdate = true
      leftHold.current.visible = true
    }
    // Whether a button went down this frame; every one is read each frame, so its state stays current.
    const hasGoneDown = (id: string, isDown: boolean): boolean => {
      const wasDown = down.current.has(id)
      if (isDown) down.current.add(id)
      else down.current.delete(id)
      return isDown && !wasDown
    }
    const pressed = (state: string | undefined) => state === 'pressed'
    const isTrigger = hasGoneDown('rt', pressed(right?.gamepad['xr-standard-trigger']?.state))
    const isLeftTrigger = hasGoneDown('lt', pressed(left?.gamepad['xr-standard-trigger']?.state))
    const isA = hasGoneDown('a', pressed(right?.gamepad['a-button']?.state))
    const isB = hasGoneDown('b', pressed(right?.gamepad['b-button']?.state))
    const isY = hasGoneDown('y', pressed(left?.gamepad['y-button']?.state))
    const x = right?.gamepad['xr-standard-thumbstick']?.xAxis ?? 0
    const isStickRight = hasGoneDown('sr', x > 0.7)
    const isStickLeft = hasGoneDown('sl', x < -0.7)
    const step = isStickRight ? 1 : isStickLeft ? -1 : 0

    if (isB || isY) {
      setIsTutorialOpen(true)
      setTutorialKey(key => key + 1)
      return
    }
    if (isTutorialOpen) {
      if (isTrigger) setIsTutorialOpen(false)
      return
    }
    if (phase === 'touching') {
      if (isTrigger && tipPoint) touch(tipPoint)
      if (isA && variant === 'A') setNext(after(next))
      return
    }
    if (isA) return restart('Neu antippen')
    if (phase === 'choosing') {
      if (step !== 0) setCandidate(current => (current + step + candidates.length) % candidates.length)
      const pair = candidates[candidate]
      if (isTrigger && pair) align(pair, touches)
      return
    }
    if (variant === 'B') {
      if (isTrigger) showFurnishing(furnishing + 1)
      if (isLeftTrigger) showFurnishing(furnishing - 1)
    } else if (step !== 0) showFurnishing(furnishing + step)
  })

  const pair = candidates[candidate]
  const preview = phase === 'choosing' && pair ? alignmentOf(footprint, pair, touches) : undefined
  const shown = furnishings[furnishing]
  const deviation = alignment && `Abweichung ${deviationText(alignment.deviation, isFootprintMeasured)}`
  const status = [
    `Prototyp ${variant} · ${phase}${isTutorialOpen ? ' · Hilfe offen' : ''}`,
    message,
    deviation,
    `Furnishing: ${shown?.name}`,
    `Tiefe: ${session?.depthUsage ?? 'aus'}`,
    alignment && `Boden: y = ${alignment.position[1].toFixed(3)} m`
  ]
    .filter(Boolean)
    .join('\n')
  const hud =
    phase === 'touching'
      ? variant === 'B'
        ? `Ecke ${touches.length + 1} antippen (auf der Seite als ${touches.length + 1} markiert)`
        : `Ecke ${touches.length + 1} von 2: eine beliebige Ecke antippen`
      : phase === 'choosing'
        ? `Lage ${candidate + 1} von ${candidates.length}: Thumbstick wechselt, Trigger bestätigt`
        : [shown?.name, deviation, message].filter(Boolean).join('\n')
  const centre = footprint.reduce(([sx, sy], [x, y]) => [sx + x / footprint.length, sy + y / footprint.length], [0, 0])

  return (
    <>
      <mesh ref={tip} visible={false}>
        <sphereGeometry args={[0.006]} />
        <meshBasicMaterial color="red" />
      </mesh>
      {phase !== 'aligned' &&
        touches.map((point, i) => (
          <mesh key={i} position={point.toArray()}>
            <sphereGeometry args={[0.008]} />
            <meshBasicMaterial color="lime" />
          </mesh>
        ))}
      {alignment && (
        <AlignedRoom alignment={alignment} footprint={footprint} homeSlug={homeSlug} boxes={shown?.boxes ?? []} />
      )}
      {preview && (
        <Aligned alignment={preview}>
          <FootprintLine footprint={footprint} color="orange" />
        </Aligned>
      )}
      {variant === 'B' && alignment && (
        <Aligned alignment={alignment}>
          <group position={[centre[0] ?? 0, centre[1] ?? 0, 1700]} rotation-x={Math.PI / 2} scale={1000}>
            <Billboard>
              <Sign text={shown?.name ?? ''} size={0.12} maxWidth={3} />
            </Billboard>
          </group>
        </Aligned>
      )}
      <group ref={leftHold} matrixAutoUpdate={false} visible={false}>
        {variant === 'A' && phase === 'touching' && (
          <group position={[0, 0.06, 0.02]}>
            <MiniFootprint footprint={footprint} next={next} touched={touchedCorners} />
          </group>
        )}
        <Billboard position={[0, variant === 'A' ? 0.12 : 0.06, 0]}>
          {variant === 'A' && (
            <Sign
              text={phase === 'touching' ? 'Rote Ecke antippen · A: andere Ecke' : (hud ?? '')}
              size={0.014}
              position={[0, 0.05, 0]}
            />
          )}
          <Sign text={status} size={0.007} maxWidth={0.2} />
        </Billboard>
      </group>
      {variant !== 'A' && !isTutorialOpen && (
        <Follow ahead={0.8} below={0.3} isFollowing>
          <Sign text={hud} size={0.02} maxWidth={0.5} />
        </Follow>
      )}
      {isTutorialOpen && (
        <Follow key={tutorialKey} ahead={0.9} below={0.1} isFollowing={false}>
          <Card text={tutorials[variant]} />
        </Follow>
      )}
    </>
  )
}
