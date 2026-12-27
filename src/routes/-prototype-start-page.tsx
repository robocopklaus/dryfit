// PROTOTYPE, throwaway: what makes the start page stop being dull? A and B lay each Home's Storeys out as parts on the
// cutting mat, cut from its own green or from light board; C and D stand every Home on it as its 3D model, empty or
// furnished. All on `/`, switched with `?variant=a|b|c|d`; `&bare=true` hides the bar for a screenshot.
import { Link, useNavigate } from '@tanstack/react-router'
import { type CSSProperties, useEffect } from 'react'
import type { Home } from '@/domain/index.ts'
import type { Point } from '@/lib/geometry/index.ts'
import { m } from '@/paraglide/messages.js'
import { ModelsOnMat } from './-prototype-models-on-mat.tsx'

export interface StoreyParts {
  readonly id: string
  readonly name: string
  readonly footprints: Point[][]
}

export interface HomeParts {
  readonly id: string
  readonly slug: string
  readonly name: string
  /** Highest first. */
  readonly storeys: StoreyParts[]
}

export type Variant = 'a' | 'b' | 'c' | 'd'

const variantNames: Record<Variant, string> = {
  a: 'Mat green, white outlines',
  b: 'Light board',
  c: 'Models on one mat',
  d: 'Models, furnished'
}

const variants: Variant[] = ['a', 'b', 'c', 'd']
const neighbourOf = (variant: Variant, step: number): Variant =>
  variants[(variants.indexOf(variant) + step + variants.length) % variants.length] ?? 'a'

const boundsOf = (footprints: Point[][]) => {
  const xs = footprints.flat().map(([x]) => x)
  const ys = footprints.flat().map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.max(...ys)]
  return { left, top, width: Math.max(...xs) - left, height: top - Math.min(...ys) }
}

/** The whole metres a length takes on the mat. */
const metresOf = (length: number): number => Math.ceil(length / 1000 - 1e-6)

/** So many of the mat's squares. */
const squares = (count: number): string => `calc(var(--metre) * ${count})`

/** A height that lettering needs, rounded up to whole squares, so what follows lies on the mat's lines again. */
const wholeSquares = (length: string): string => `round(up, ${length}, var(--metre))`

interface StoreyPartProps {
  readonly storey: StoreyParts
  readonly variant: Variant
}

/** A Storey's Rooms from above, to the page's one scale, its left and lower edge on lines of the mat. */
const StoreyPart = ({ storey: { name, footprints }, variant }: StoreyPartProps) => {
  const { left, top, width, height } = boundsOf(footprints)
  return (
    <div className="flex flex-col" style={{ width: squares(metresOf(width)) }}>
      <svg
        viewBox={`${left} ${-top} ${width} ${height}`}
        className="overflow-visible"
        style={{ width: squares(width / 1000), height: squares(height / 1000) }}
        aria-hidden
      >
        {footprints.map((footprint, i) => (
          <polygon
            key={i}
            points={footprint.map(([x, y]) => `${x},${-y}`).join(' ')}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            className={
              variant === 'a' ? 'fill-mat-inside stroke-foreground stroke-2' : 'fill-(--wall) stroke-mat stroke-2'
            }
          />
        ))}
      </svg>
      <span className="pt-1.5 text-sm leading-tight" style={{ height: wholeSquares('2rem') }}>
        {/* On a patch of the mat, as a Plan's lettering is, so no line of it runs through the name. */}
        <span className="bg-mat pr-1">{name}</span>
      </span>
    </div>
  )
}

interface PartsOnMatProps {
  readonly homes: HomeParts[]
  readonly variant: Variant
}

const PartsOnMat = ({ homes, variant }: PartsOnMatProps) => {
  const widths = homes.map(({ storeys }) => storeys.map(({ footprints }) => metresOf(boundsOf(footprints).width)))
  // A square between two Storeys and one at each side of the page.
  const widestRow = Math.max(1, ...widths.map(row => row.reduce((sum, width) => sum + width + 1, 1)))
  const widestStorey = Math.max(1, ...widths.flat()) + 2
  // Every Home in one row where the page is wide enough for squares of 24 px, else its Storeys wrap; whole pixels, so
  // the mat's lines stay sharp.
  const metre = `round(down, max(min(48px, 100cqw / ${widestRow}), min(24px, 100cqw / ${widestStorey})), 1px)`
  return (
    <div className="@container min-h-0 flex-1 overflow-y-auto bg-mat text-foreground on-mat">
      <ul
        className="flex min-h-full flex-col"
        style={
          {
            '--metre': metre,
            padding: `${squares(1)} ${squares(1)} 0`,
            backgroundImage:
              'linear-gradient(var(--mat-lines) 1px, transparent 1px), linear-gradient(90deg, var(--mat-lines) 1px, transparent 1px)',
            backgroundSize: 'var(--metre) var(--metre)'
          } as CSSProperties
        }
      >
        {homes.map(({ id, slug, name, storeys }) => (
          <li key={id} className="group relative" style={{ paddingBottom: wholeSquares('1.5rem') }}>
            <h2
              className="flex items-start text-2xl leading-none font-semibold"
              style={{ height: wholeSquares('2.25rem') }}
            >
              <Link
                to="/homes/$homeSlug"
                params={{ homeSlug: slug }}
                // Over the Home's parts too, so they open it.
                className="bg-mat pr-1.5 underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0 focus-visible:underline"
              >
                {name}
              </Link>
            </h2>
            {storeys.length === 0 ? (
              <p style={{ height: wholeSquares('2rem') }}>
                <span className="bg-mat pr-1">{m.noHomeRooms()}</span>
              </p>
            ) : (
              <div className="flex flex-wrap items-end" style={{ gap: `0 ${squares(1)}` }}>
                {storeys.map(storey => (
                  <StoreyPart key={storey.id} storey={storey} variant={variant} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

interface PrototypeStartPageProps {
  readonly homes: HomeParts[]
  readonly wholeHomes: Home[]
  readonly variant: Variant
  readonly isBare: boolean
}

export const PrototypeStartPage = ({ homes, wholeHomes, variant, isBare }: PrototypeStartPageProps) => {
  const navigate = useNavigate({ from: '/' })
  useEffect(() => {
    const flip = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowLeft' || key === 'ArrowRight')
        void navigate({ search: { variant: neighbourOf(variant, key === 'ArrowLeft' ? -1 : 1) }, replace: true })
    }
    window.addEventListener('keydown', flip)
    return () => window.removeEventListener('keydown', flip)
  }, [navigate, variant])
  return (
    <>
      {variant === 'a' || variant === 'b' ? (
        <PartsOnMat homes={homes} variant={variant} />
      ) : (
        <ModelsOnMat homes={wholeHomes} isFurnished={variant === 'd'} />
      )}
      {import.meta.env.DEV && !isBare && (
        <Link
          from="/"
          to="."
          search={{ variant: neighbourOf(variant, 1) }}
          replace
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ruler-print px-4 py-2 text-sm text-white shadow-lg"
        >
          {`← ${variant.toUpperCase()}: ${variantNames[variant]} →`}
        </Link>
      )}
    </>
  )
}
