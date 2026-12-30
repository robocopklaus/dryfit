import { Link } from '@tanstack/react-router'
import { SidebarContent, SidebarGroup, SidebarHeader } from '@/components/ui/sidebar.tsx'
import {
  chosenFurnishingOf,
  conflictCountOf,
  type FinishablePart,
  hasUnmeasuredPart,
  type Home,
  partsWithoutFinishOf,
  type SavedRoom,
  type Storey
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { Fit } from './-fit.tsx'

const partNames: Record<FinishablePart, () => string> = { floor: m.floor, walls: m.walls, ceiling: m.ceiling }

interface RoomStandingProps {
  readonly home: Home
  readonly room: SavedRoom
}

/** What is chosen for the Room or still open, whether it fits, and what is left to measure and to pick. */
const RoomStanding = ({ home, room }: RoomStandingProps) => {
  const chosen = chosenFurnishingOf(room)
  const bareParts = partsWithoutFinishOf(room)
  return (
    <>
      {chosen ? (
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 wrap-break-word">{chosen.name}</span>
          <Fit conflictCount={conflictCountOf(room, chosen, home.products)} />
        </span>
      ) : (
        <span className="block">{m.stillOpen()}</span>
      )}
      {hasUnmeasuredPart(room) && <span className="block text-xs">{m.unmeasuredLegend()}</span>}
      {bareParts.length > 0 && (
        <span className="block text-xs text-muted-foreground">
          {m.noFinish({ parts: bareParts.map(part => partNames[part]()).join(', ') })}
        </span>
      )}
    </>
  )
}

interface StoreyRoomsProps {
  readonly home: Home
  readonly storey: Storey
  /** The view each Room opens in, 3D without it. */
  readonly view?: 'plan' | undefined
}

/** A link to each of the Storey's Rooms with its Chosen Furnishing, saying where the Room stands. */
const StoreyRooms = ({ home, storey, view }: StoreyRoomsProps) => (
  <ul aria-label={storey.name} className="flex flex-col gap-1">
    {storey.rooms.map(room => (
      <li key={room.slug}>
        <Link
          to="/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug"
          params={{ homeSlug: home.slug, storeySlug: storey.slug, roomSlug: room.slug }}
          search={{ view, furnishing: chosenFurnishingOf(room)?.slug }}
          className="block rounded-md p-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block font-medium wrap-break-word">{room.name}</span>
          <RoomStanding home={home} room={room} />
        </Link>
      </li>
    ))}
  </ul>
)

interface RoomListProps {
  readonly home: Home
  /** The Storey whose Rooms are listed; without it every Storey's are, each under its Storey's Name, highest first. */
  readonly storey?: Storey
  readonly view?: 'plan' | undefined
}

/** What the right sidebar holds beside a Home or a Storey that has Rooms, the same when it is shown empty. */
export const RoomList = ({ home, storey: shown, view }: RoomListProps) => (
  <>
    <SidebarHeader className="h-12 shrink-0 justify-center border-b px-4 text-sm font-semibold">
      {m.rooms()}
    </SidebarHeader>
    <SidebarContent>
      <nav aria-label={m.rooms()}>
        {(shown ? [shown] : home.storeys.toReversed())
          .filter(({ rooms }) => rooms.length > 0)
          .map(storey => (
            <SidebarGroup key={storey.slug}>
              {!shown && <p className="px-2 py-1 text-xs wrap-break-word text-muted-foreground">{storey.name}</p>}
              <StoreyRooms home={home} storey={storey} view={view} />
            </SidebarGroup>
          ))}
      </nav>
    </SidebarContent>
  </>
)
