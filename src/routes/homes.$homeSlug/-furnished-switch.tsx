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
 * other search params. An `empty` the page ignores never reaches it: the router redirects to the URL without it.
 */
export const FurnishedSwitch = ({ from }: FurnishedSwitchProps) => (
  <SwitchTrack label={m.furnishing()}>
    {[
      { empty: 'true' as const, label: m.empty() },
      { empty: undefined, label: m.furnished() }
    ].map(({ empty, label }) => (
      <Link
        key={label}
        from={from}
        to="."
        search={previous => ({ ...previous, empty })}
        activeOptions={{ exact: true }}
        className={buttonVariants({ variant: 'switch', size: 'sm' })}
      >
        {label}
      </Link>
    ))}
  </SwitchTrack>
)
