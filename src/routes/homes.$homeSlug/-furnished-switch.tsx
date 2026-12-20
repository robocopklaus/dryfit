import { Link } from '@tanstack/react-router'
import { buttonVariants } from '@/components/ui/button.tsx'
import { m } from '@/paraglide/messages.js'
import { SwitchTrack } from './-switch-track.tsx'

interface FurnishedSwitchProps {
  /** The page's route, whose other search params each link keeps. */
  readonly from: '/homes/$homeSlug/' | '/homes/$homeSlug/storeys/$storeySlug/'
}

/**
 * Links between a Home or Storey empty and furnished, the one shown marked as the current page, each keeping the page's
 * other search params. A `furnished` the page ignores never reaches it: the router redirects to the URL without it.
 */
export const FurnishedSwitch = ({ from }: FurnishedSwitchProps) => (
  <SwitchTrack label={m.furnishing()}>
    {[
      { furnished: undefined, label: m.empty() },
      { furnished: 'true' as const, label: m.furnished() }
    ].map(({ furnished, label }) => (
      <Link
        key={label}
        from={from}
        to="."
        search={previous => ({ ...previous, furnished })}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
)
