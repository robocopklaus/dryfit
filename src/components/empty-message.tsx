import { RulerFigure } from '@/components/folding-ruler.tsx'
import type { RulerFigureName } from '@/components/ruler-figures.ts'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty.tsx'

interface EmptyMessageProps {
  /** Shown over the message, as `docs/identity.md` says under Ruler. */
  readonly figure: RulerFigureName
  /** Says why there is nothing to show, such as that a Storey has no Rooms yet. */
  readonly children: string
}

/** Fills a page, or its view, that has nothing to show, such as that of a Storey without Rooms. */
export const EmptyMessage = ({ figure, children }: EmptyMessageProps) => (
  // Stretched across a page that aligns its parts to the start, so it centres in all the space it fills.
  <Empty className="self-stretch">
    <RulerFigure figure={figure} />
    <EmptyHeader>
      <EmptyDescription>{children}</EmptyDescription>
    </EmptyHeader>
  </Empty>
)
