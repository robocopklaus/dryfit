import { Link } from '@tanstack/react-router'
import { buttonVariants } from '@/components/ui/button.tsx'
import { m } from '@/paraglide/messages.js'
import { SwitchTrack } from '../-switch-track.tsx'

interface ViewSwitchProps {
  /** The page's route, whose other search params each link keeps. */
  readonly from: '/homes/$homeSlug/storeys/$storeySlug/' | '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug'
}

/**
 * Links between a Storey or Room in 3D and its Plan, the one shown marked as the current page, each keeping the page's
 * other search params but `piece`, which only a Room's Plan has. A `view` the page ignores never reaches it: the router
 * redirects to the URL without it.
 */
export const ViewSwitch = ({ from }: ViewSwitchProps) => (
  <SwitchTrack label={m.view()}>
    {[
      { view: undefined, label: m.threeD() },
      { view: 'plan' as const, label: m.plan() }
    ].map(({ view, label }) => (
      <Link
        key={label}
        from={from}
        to="."
        search={previous => {
          const { piece: _piece, ...kept } = { piece: undefined, ...previous }
          return { ...kept, view }
        }}
        // Current beside a `piece` too, which it does not carry.
        activeOptions={{ explicitUndefined: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
)
