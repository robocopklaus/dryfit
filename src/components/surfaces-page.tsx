import { ClientOnly } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { Surface } from '@/domain/index.ts'
import { SurfacesView } from './surfaces-view.tsx'

interface SurfacesPageProps {
  readonly heading: string
  /** Shows where the page sits, above its heading. */
  readonly breadcrumb: ReactNode
  /** The surfaces filling the page in 3D; without any the page shows no 3D view. */
  readonly surfaces: Surface[]
  /** Shown under the heading, above the 3D view. */
  readonly children?: ReactNode
}

/** A page filled by surfaces in 3D, such as a Room's, with its breadcrumb and heading in the top left corner. */
export const SurfacesPage = ({ heading, breadcrumb, surfaces, children }: SurfacesPageProps) => (
  <main className="relative h-svh">
    {surfaces.length > 0 && (
      <ClientOnly>
        <SurfacesView surfaces={surfaces} />
      </ClientOnly>
    )}
    <div className="absolute top-4 left-4 flex flex-col gap-3">
      <header className="flex flex-col gap-1">
        {breadcrumb}
        <h1 className="font-heading text-xl font-semibold tracking-tight">{heading}</h1>
      </header>
      {children}
    </div>
  </main>
)
