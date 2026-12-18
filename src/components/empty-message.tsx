import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty.tsx'

interface EmptyMessageProps {
  /** Says what there is none of, such as that a Storey has no Rooms yet. */
  readonly children: string
}

/** Fills the space where a page shows what it lists, such as a Storey's Rooms in 3D, when there is nothing to show. */
export const EmptyMessage = ({ children }: EmptyMessageProps) => (
  // Stretched across a page that aligns its parts to the start, so it centres in all the space it fills.
  <Empty className="self-stretch">
    <EmptyHeader>
      <EmptyDescription>{children}</EmptyDescription>
    </EmptyHeader>
  </Empty>
)
