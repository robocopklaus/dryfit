/* oxlint-disable -- PROTOTYPE (prototype/group-b): throwaway code, not polished. */
// PROTOTYPE (prototype/group-b), throwaway: three page designs of Group B behind `?variant=`.
//
// | variant | visual language       | Plan dimensions                                  |
// | 1       | today's colours       | labels inside the Rooms, with collision rules    |
// | 2       | "Bauzeichnung"        | labels inside the Rooms, with collision rules    |
// | 3       | "Bauzeichnung"        | dimension chains outside the outer Walls         |
// | 4       | "Bauzeichnung"        | one chain of the outline's Walls a side, overall  |
// | 5       | "Bauzeichnung"        | overall width and depth only                     |
// In 3 to 5 a Room shows its inside sizes on hover, or after a click or tap.
//
// The overlays (view controls on the view, navigation in the side panel) are the same in all three.
import { useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect } from 'react'
import { z } from 'zod'

export const variants = ['1', '2', '3', '4', '5'] as const
export type Variant = (typeof variants)[number]

export const variantSearchSchema = z.object({ variant: z.enum(variants).optional().catch(undefined) })

const names: Record<Variant, string> = {
  '1': "today's colours · labels in the Rooms",
  '2': 'Bauzeichnung · labels in the Rooms',
  '3': 'Bauzeichnung · dimension chains',
  '4': 'Bauzeichnung · outline chains only',
  '5': 'Bauzeichnung · overall sizes only'
}

export const useVariant = (): Variant => (useSearch({ strict: false }) as { variant?: Variant }).variant ?? '1'

export const isDrawingLook = (variant: Variant): boolean => variant !== '1'

/** The floating bar that cycles the variants, with ← and → too; never in a production build. */
export const PrototypeSwitcher = () => {
  const variant = useVariant()
  const index = variants.indexOf(variant)
  const go = (step: number) => {
    const next = variants[(index + step + variants.length) % variants.length] ?? '1'
    // A full load, as the 3D views read the look's tokens while rendering, before a navigation could set them.
    const url = new URL(window.location.href)
    url.searchParams.set('variant', next)
    window.location.replace(url)
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable]')) return
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  if (!import.meta.env.DEV) return null
  return (
    <div className="fixed bottom-2 left-2 z-50 flex items-center gap-1 rounded-full bg-fuchsia-950 px-1 py-0.5 text-xs whitespace-nowrap text-white shadow-lg">
      <button
        type="button"
        aria-label="Previous variant"
        className="rounded-full p-1 hover:bg-white/20"
        onClick={() => go(-1)}
      >
        <ChevronLeft className="size-3.5" />
      </button>
      <span className="tabular-nums">
        {variant} <span className="opacity-70">({names[variant]})</span>
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className="rounded-full p-1 hover:bg-white/20"
        onClick={() => go(1)}
      >
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  )
}
