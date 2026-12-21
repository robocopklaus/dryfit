// PROTOTYPE, throw away: "How should controlling a Room in mixed reality on a Quest 3 feel, without a panel?" Three
// variants, switchable with `?variant=` on the Room page: A, a small Footprint above the left controller marks the corner
// to touch; B, the two corners are chosen on this page beforehand; C, any two corners are touched and the fitting
// placement is picked after. Not production code: German text inline, no tests.
// The prototype's text stays German and inline instead of in Paraglide's messages.
/* oxlint-disable react/jsx-no-literals */
import { Canvas } from '@react-three/fiber'
import { createXRStore, useXR, XR } from '@react-three/xr'
import { ClientOnly, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { buttonVariants } from '@/components/ui/button.tsx'
import type { Point } from '@/lib/geometry/index.ts'
import { longestEdgeOf, type Variant, type XrFurnishing } from './-xr-prototype-parts.tsx'
import { XrSession } from './-xr-prototype-session.tsx'

export const variants: Variant[] = ['A', 'B', 'C']

const variantNames: Record<Variant, string> = {
  A: 'Grundriss am Controller',
  B: 'Ecken auf der Seite wählen',
  C: 'Frei antippen, Lage wählen'
}

interface XrPrototypeProps {
  readonly variant: Variant
  readonly homeSlug: string
  readonly footprint: Point[]
  readonly isFootprintMeasured: boolean
  readonly furnishings: XrFurnishing[]
  readonly initialIndex: number
}

interface CornerPickerProps {
  readonly footprint: Point[]
  readonly corners: [number, number]
  readonly onPick: (corners: [number, number]) => void
}

/** The Footprint from above: a click makes a corner the second one, the second one becoming the first. */
const CornerPicker = ({ footprint, corners, onPick }: CornerPickerProps) => {
  const xs = footprint.map(([x]) => x)
  const ys = footprint.map(([, y]) => y)
  const [minX, maxY] = [Math.min(...xs), Math.max(...ys)]
  const scale = 180 / Math.max(Math.max(...xs) - minX, maxY - Math.min(...ys), 1)
  const points = footprint.map(([x, y]): Point => [10 + (x - minX) * scale, 10 + (maxY - y) * scale])
  return (
    <svg viewBox="0 0 200 200" className="size-48 rounded-md border bg-background">
      <polygon points={points.map(point => point.join(',')).join(' ')} className="fill-muted stroke-foreground" />
      {points.map(([x, y], i) => {
        const number = corners.indexOf(i) + 1
        return (
          <g key={i} onClick={() => i !== corners[1] && onPick([corners[1], i])} className="cursor-pointer">
            <circle cx={x} cy={y} r={number ? 9 : 6} className={number ? 'fill-red-500' : 'fill-gray-400'} />
            {number > 0 && (
              <text x={x} y={y + 3.5} textAnchor="middle" className="fill-white text-[10px] font-bold">
                {number}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

const XrPrototypeClient = ({
  variant,
  homeSlug,
  footprint,
  isFootprintMeasured,
  furnishings,
  initialIndex
}: XrPrototypeProps) => {
  const navigate = useNavigate({ from: '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug' })
  const [store] = useState(() =>
    createXRStore({
      emulate: false,
      depthSensing: true,
      hitTest: false,
      anchors: false,
      planeDetection: false,
      meshDetection: false,
      handTracking: false,
      hand: false,
      controller: { rayPointer: false, grabPointer: false, teleportPointer: false }
    })
  )
  const [isArSupported, setIsArSupported] = useState(() => (navigator.xr ? undefined : false))
  const [corners, setCorners] = useState(() => longestEdgeOf(footprint))
  const shownIndex = useRef(initialIndex)
  useEffect(() => {
    navigator.xr?.isSessionSupported('immersive-ar').then(setIsArSupported, () => setIsArSupported(false))
  }, [])
  // Back on the page, it shows the Furnishing last shown in the headset.
  useEffect(
    () =>
      store.subscribe((state, previous) => {
        if (previous.session && !state.session)
          void navigate({ search: search => ({ ...search, furnishing: furnishings[shownIndex.current]?.slug }) })
      }),
    [store, navigate, furnishings]
  )
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-background/90 p-3 text-sm shadow">
      <div className="font-semibold">
        Prototyp {variant}: {variantNames[variant]}
      </div>
      {variant === 'B' && (
        <>
          <div className="text-muted-foreground">Ecke anklicken: sie wird Ecke 2, die bisherige 2 wird 1.</div>
          <CornerPicker footprint={footprint} corners={corners} onPick={setCorners} />
        </>
      )}
      <button type="button" className={buttonVariants()} disabled={!isArSupported} onClick={() => void store.enterAR()}>
        In der Brille ansehen
      </button>
      <div className="text-muted-foreground">
        {isArSupported === undefined
          ? 'Prüfe AR …'
          : isArSupported
            ? 'AR verfügbar'
            : 'Kein immersive-ar in diesem Browser'}
      </div>
      <Canvas style={{ position: 'fixed', left: 0, bottom: 0, width: 1, height: 1, pointerEvents: 'none' }}>
        <XR store={store}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[4, 10, 7]} intensity={2.5} />
          <XrSessionWhenActive
            key={variant}
            variant={variant}
            footprint={footprint}
            isFootprintMeasured={isFootprintMeasured}
            furnishings={furnishings}
            homeSlug={homeSlug}
            initialIndex={initialIndex}
            presetCorners={corners}
            onFurnishing={index => (shownIndex.current = index)}
          />
        </XR>
      </Canvas>
    </div>
  )
}

/** The prototype's session, mounted afresh each time one starts. */
const XrSessionWhenActive = (props: Parameters<typeof XrSession>[0]) => {
  const session = useXR(state => state.session)
  return session ? <XrSession {...props} /> : null
}

/** The prototype's box in the Room page's top left corner, with a switch between its variants at the bottom. */
export const XrPrototype = (props: XrPrototypeProps) => (
  <ClientOnly>
    <XrPrototypeClient {...props} />
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-3 py-1.5 text-sm text-white shadow-lg">
      {variants.map(key => (
        <Link
          key={key}
          from="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          search={search => ({ ...search, variant: key === 'A' ? undefined : key })}
          className={key === props.variant ? 'rounded-full bg-white px-2 text-black' : 'px-2'}
        >
          {key} · {variantNames[key]}
        </Link>
      ))}
    </div>
  </ClientOnly>
)
