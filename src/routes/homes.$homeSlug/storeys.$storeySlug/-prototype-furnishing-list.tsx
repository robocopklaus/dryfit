/**
 * PROTOTYPE, throw away. It asks: is comparing a Room's Furnishings better from a list at the top of the right column
 * than from the switch in the header? Four variants on the Room page, switched by `?variant=` and the black strip:
 *
 * - `today`: the switch in the header, as on `main`.
 * - `list`: a list at the top of the right column; on a phone a line below the view opens it as a sheet.
 * - `stepper`: wide as `list`; on a phone arrows in the line below the view step through the Furnishings.
 * - `panel`: wide, the list's current row unfolds to its details; on a phone the list stands below the view, no sheet.
 *
 * Verdict, 2026-12-27: `list` wins, on a wide screen and on a phone. The user gave no reason; what the variants showed:
 * the header goes from two rows to one at 1280 px, six long Names overflow today's switch at both widths and wrap in the
 * column, and on a phone the line below the view keeps the Plan in place when a Piece is picked, at two taps a change.
 *
 * The Chosen Furnishing is made up below, as neither the schema nor the file knows one yet.
 */
import { Link } from '@tanstack/react-router'
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, SmartphoneIcon, XIcon } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { cn } from 'cn'
import { SidebarContent, SidebarHeader, useSidebar } from '@/components/ui/sidebar.tsx'
import {
  boxesOf,
  floorAreaOf,
  isFloorAreaUnmeasured,
  type Home,
  type PieceBox,
  type SavedProduct,
  type SavedRoom
} from '@/domain/index.ts'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import { ConflictLines } from './-conflict-list.tsx'

const roomPath = '/homes/$homeSlug/storeys/$storeySlug/rooms/$roomSlug'

const variants = [
  { key: 'today', name: 'Today: switch in the header' },
  { key: 'list', name: 'List: column, phone sheet' },
  { key: 'stepper', name: 'Stepper: column, phone arrows' },
  { key: 'panel', name: 'Panel: unfolding rows, phone no sheet' }
] as const
export type Variant = (typeof variants)[number]['key']

/** The slug of the made-up Chosen Furnishing by `<Home>/<Room>`; a Room left out is still open. */
const chosenSlugs: Record<string, string> = {
  'sample-home/study': 'sideboards',
  'sample-home/bedroom': 'window-seat',
  'sample-home/living-room': 'stove-shelf',
  'canal-house/study': 'fitted-wardrobes-under-the-slope',
  'canal-house/bedroom': 'side-tables'
}

const english = {
  furnishings: 'Furnishings',
  chosen: 'Chosen',
  stillOpen: 'Still open',
  fits: 'Fits',
  conflicts: (count: number) => (count === 1 ? '1 conflict' : `${count} conflicts`),
  room: 'Room',
  picked: 'Picked',
  previous: 'Previous',
  next: 'Next'
}
const german: typeof english = {
  furnishings: 'Einrichtungen',
  chosen: 'Gewählt',
  stillOpen: 'Noch offen',
  fits: 'Passt',
  conflicts: count => (count === 1 ? '1 Konflikt' : `${count} Konflikte`),
  room: 'Raum',
  picked: 'Ausgewählt',
  previous: 'Zurück',
  next: 'Weiter'
}
const words = () => (getLocale() === 'de' ? german : english)

interface Choice {
  /** None for the Room empty. */
  readonly slug: string | undefined
  readonly name: string
  readonly conflictCount: number
  readonly isChosen: boolean
}

const countConflicts = (boxes: PieceBox[]) => boxes.reduce((sum, { conflicts }) => sum + conflicts.length, 0)

/** Each Furnishing of the Room, then the Room empty; none for a Room without Furnishings. */
export const choicesOf = (home: Home, room: SavedRoom): Choice[] => {
  if (room.furnishings.length === 0) return []
  const chosen = chosenSlugs[`${home.slug}/${room.slug}`]
  return [
    ...room.furnishings.map(furnishing => ({
      slug: furnishing.slug,
      name: furnishing.name,
      conflictCount: countConflicts(boxesOf(room, furnishing, home.products)),
      isChosen: furnishing.slug === chosen
    })),
    { slug: undefined, name: m.empty(), conflictCount: 0, isChosen: false }
  ]
}

interface ChoiceLinkProps {
  readonly choice: Choice
  readonly className: string
  readonly label?: string
  readonly children: ReactNode
}

/** Shows the Furnishing, or the Room empty, and closes the phone's sheet. */
const ChoiceLink = ({ choice, className, label, children }: ChoiceLinkProps) => {
  const { setOpenMobile } = useSidebar('right')
  return (
    <Link
      from={roomPath}
      to="."
      search={({ piece: _piece, ...previous }) => ({ ...previous, furnishing: choice.slug })}
      activeOptions={{ explicitUndefined: true }}
      aria-label={label}
      onClick={() => setOpenMobile(false)}
      className={className}
    >
      {children}
    </Link>
  )
}

interface ConflictCountProps {
  readonly count: number
}

/** A scrap of barrier tape with the number of conflicts on it, or that all fits. */
const ConflictCount = ({ count }: ConflictCountProps) =>
  count === 0 ? (
    <span className="shrink-0 text-xs leading-5 opacity-75">{words().fits}</span>
  ) : (
    <span className="flex h-5 shrink-0 items-stretch border border-destructive bg-destructive text-xs font-medium text-destructive-foreground tabular-nums before:w-2.5 before:bg-barrier-tape">
      <span aria-hidden className="self-center px-1.5">
        {count}
      </span>
      <span className="sr-only">{words().conflicts(count)}</span>
    </span>
  )

const Chosen = () => (
  <span className="flex items-center gap-1 text-xs">
    <CheckIcon className="size-3" />
    {words().chosen}
  </span>
)

interface FurnishingListProps {
  readonly choices: Choice[]
  readonly shown: string | undefined
  /** Shown below the current row, within the list. */
  readonly unfolded?: ReactNode
}

const FurnishingList = ({ choices, shown, unfolded }: FurnishingListProps) => (
  <nav aria-label={words().furnishings} className="p-2">
    <ul className="flex flex-col gap-0.5">
      {choices.map(choice => (
        <li key={choice.slug ?? ''}>
          <ChoiceLink
            choice={choice}
            className="flex min-h-9 items-start gap-2 rounded-md p-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-ruler-yellow aria-[current=page]:text-ruler-print"
          >
            <span className="min-w-0 flex-1">
              <span className={cn('block', choice.slug !== undefined && 'font-medium')}>{choice.name}</span>
              {choice.isChosen && <Chosen />}
            </span>
            {choice.slug !== undefined && <ConflictCount count={choice.conflictCount} />}
          </ChoiceLink>
          {choice.slug === shown && unfolded}
        </li>
      ))}
    </ul>
  </nav>
)

const sizeOf = ({ width, depth, height }: SavedProduct) => {
  const format = new Intl.NumberFormat(getLocale(), { useGrouping: 'min2' })
  return m.productSize({ width: format.format(width), depth: format.format(depth), height: format.format(height) })
}

const pieceNameOf = ({ product, piece }: PieceBox<SavedProduct>) =>
  m.numberedPiece({ product: product.name, number: String(piece + 1) })

const YellowMark = () => <span className="mt-1 size-3 shrink-0 rounded-xs bg-ruler-yellow" />

const pieceDetailsId = 'prototype-piece-details'

interface PieceDetailsProps {
  readonly box: PieceBox<SavedProduct>
}

const PieceDetails = ({ box }: PieceDetailsProps) => (
  <section id={pieceDetailsId} aria-label={words().picked} className="flex gap-2 border-t px-4 py-3 text-sm">
    <YellowMark />
    <div>
      <h2 className="font-medium">{pieceNameOf(box)}</h2>
      <p className="text-xs text-muted-foreground tabular-nums">{sizeOf(box.product)}</p>
      {box.conflicts.length > 0 && <ConflictLines boxes={[box]} />}
    </div>
  </section>
)

interface RoomDetailsProps {
  readonly room: SavedRoom
  readonly finishLines: string[]
}

const RoomDetails = ({ room, finishLines }: RoomDetailsProps) => {
  const area = m.floorArea({
    area: new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      floorAreaOf(room) / 1_000_000
    )
  })
  return (
    <section className="border-t px-4 py-3 text-xs">
      <h2 className="mb-1 text-sm font-medium">{room.name}</h2>
      <p className="tabular-nums">{isFloorAreaUnmeasured(room) ? m.unmeasuredSize({ size: area }) : area}</p>
      {finishLines.map(line => (
        <p key={line}>{line}</p>
      ))}
      {isFloorAreaUnmeasured(room) && <p className="text-muted-foreground">{m.unmeasuredLegend()}</p>}
    </section>
  )
}

export interface PrototypeProps extends RoomDetailsProps {
  readonly variant: Exclude<Variant, 'today'>
  readonly choices: Choice[]
  /** The slug of the Furnishing shown. */
  readonly shown: string | undefined
  readonly picked: PieceBox<SavedProduct> | undefined
  /** What does not fit and the Products, each in a `SidebarGroup`; nothing while the Room is empty. */
  readonly furnishingDetails: ReactNode
}

const DetailSections = ({ variant, choices, shown, picked, furnishingDetails, ...room }: PrototypeProps) => {
  const { isMobile } = useSidebar('right')
  const piece = picked && <PieceDetails box={picked} />
  // On a phone the panel is too low for a row to unfold in: the rows below it would leave it.
  const isUnfolding = variant === 'panel' && !isMobile
  return (
    <>
      {choices.length > 0 && (
        <FurnishingList
          choices={choices}
          shown={shown}
          unfolded={
            isUnfolding &&
            shown !== undefined && (
              <div className="mb-2 ml-2 border-l-2 border-ruler-yellow">
                {piece}
                {furnishingDetails}
              </div>
            )
          }
        />
      )}
      {!isUnfolding && (
        <>
          {piece}
          {furnishingDetails && <div className="border-t">{furnishingDetails}</div>}
        </>
      )}
      <RoomDetails {...room} />
    </>
  )
}

/** The right column, always there. */
export const PrototypeDetails = (props: PrototypeProps) => {
  const { choices } = props
  return (
    <>
      <SidebarHeader className="h-12 shrink-0 flex-row items-center justify-between border-b px-4 text-sm font-semibold">
        {choices.length > 0 ? words().furnishings : words().room}
        {choices.length > 0 && !choices.some(({ isChosen }) => isChosen) && (
          <span className="text-xs font-normal text-muted-foreground">{words().stillOpen}</span>
        )}
      </SidebarHeader>
      <SidebarContent>
        <DetailSections {...props} />
      </SidebarContent>
    </>
  )
}

interface LineProps {
  readonly title: string
  readonly subtitle: ReactNode
  readonly conflictCount: number | undefined
  readonly isPiece?: boolean
  readonly onClick: () => void
}

/** A line below the phone's view that opens the details. */
const Line = ({ title, subtitle, conflictCount, isPiece, onClick }: LineProps) => (
  <button
    type="button"
    onClick={onClick}
    className="flex h-14 min-w-0 flex-1 items-center gap-3 px-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
  >
    {isPiece && <YellowMark />}
    <span className="min-w-0 flex-1">
      <span className="block truncate font-medium">{title}</span>
      <span className="block truncate text-xs text-muted-foreground tabular-nums">{subtitle}</span>
    </span>
    {conflictCount !== undefined && <ConflictCount count={conflictCount} />}
    <ChevronUpIcon className="size-4 shrink-0 text-muted-foreground" />
  </button>
)

/** What a phone shows below the view. */
export const PrototypePhoneBar = (props: PrototypeProps) => {
  const { variant, choices, shown, picked } = props
  const { setOpenMobile } = useSidebar('right')
  const openSheet = () => setOpenMobile(true)
  const index = choices.findIndex(({ slug }) => slug === shown)
  const current = choices[index]
  const pieceLine = picked && (
    <Line
      isPiece
      title={pieceNameOf(picked)}
      subtitle={sizeOf(picked.product)}
      conflictCount={picked.conflicts.length}
      onClick={
        variant === 'panel'
          ? () => document.getElementById(pieceDetailsId)?.scrollIntoView({ behavior: 'smooth' })
          : openSheet
      }
    />
  )
  if (variant === 'panel')
    return (
      <div className="flex h-[42svh] shrink-0 flex-col border-t md:hidden">
        {pieceLine && <div className="flex shrink-0 border-b">{pieceLine}</div>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DetailSections {...props} />
        </div>
      </div>
    )
  if (!current) return pieceLine
  const currentLine = (
    <Line
      title={current.name}
      subtitle={
        <>
          {index + 1} / {choices.length}
          {current.isChosen && ` · ${words().chosen}`}
        </>
      }
      conflictCount={current.slug === undefined ? undefined : current.conflictCount}
      onClick={openSheet}
    />
  )
  if (variant === 'list') return <div className="flex shrink-0 border-t md:hidden">{pieceLine ?? currentLine}</div>
  const previous = choices.at(index - 1)
  const next = choices[(index + 1) % choices.length]
  const arrowStyle =
    'flex w-14 shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-muted'
  return (
    <div className="shrink-0 border-t md:hidden">
      {pieceLine && <div className="flex border-b">{pieceLine}</div>}
      <div className="flex">
        {previous && (
          <ChoiceLink
            choice={previous}
            label={`${words().previous}: ${previous.name}`}
            className={cn(arrowStyle, 'border-r')}
          >
            <ChevronLeftIcon className="size-5" />
          </ChoiceLink>
        )}
        {currentLine}
        {next && (
          <ChoiceLink choice={next} label={`${words().next}: ${next.name}`} className={cn(arrowStyle, 'border-l')}>
            <ChevronRightIcon className="size-5" />
          </ChoiceLink>
        )}
      </div>
    </div>
  )
}

interface PrototypeSwitcherProps {
  readonly variant: Variant
  readonly onSwitch: (variant: Variant) => void
}

/** A strip of its own below the page, not over it, as the phone's line lies where a floating bar would. */
export const PrototypeSwitcher = ({ variant, onSwitch }: PrototypeSwitcherProps) => {
  const [phoneUrl, setPhoneUrl] = useState<string>()
  const index = variants.findIndex(({ key }) => key === variant)
  useEffect(() => {
    const step = (by: number) => {
      const next = variants.at((index + by) % variants.length)
      if (next) onSwitch(next.key)
    }
    const handleKeyDown = ({ key, target }: KeyboardEvent) => {
      if (target instanceof Element && target.closest('input, textarea, [contenteditable]')) return
      if (key === 'ArrowLeft') step(-1)
      if (key === 'ArrowRight') step(1)
      if (key === 'Escape') setPhoneUrl(undefined)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [index, onSwitch])
  if (!import.meta.env.DEV) return null
  const buttonStyle = 'flex size-8 items-center justify-center rounded-full hover:bg-white/20'
  return (
    <div className="z-20 flex h-11 shrink-0 items-center justify-center gap-2 bg-black px-2 text-xs text-white">
      <button
        type="button"
        aria-label="Previous variant"
        className={buttonStyle}
        onClick={() => onSwitch(variants.at(index - 1)?.key ?? 'today')}
      >
        <ChevronLeftIcon className="size-4" />
      </button>
      <span className="min-w-56 text-center">
        {index + 1}/{variants.length} {variants[index]?.name}
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className={buttonStyle}
        onClick={() => onSwitch(variants[(index + 1) % variants.length]?.key ?? 'today')}
      >
        <ChevronRightIcon className="size-4" />
      </button>
      <button
        type="button"
        className="ml-2 flex h-8 items-center gap-1 rounded-full px-3 hover:bg-white/20 max-md:hidden"
        onClick={() => setPhoneUrl(window.location.href)}
      >
        <SmartphoneIcon className="size-4" /> Phone, 390 px
      </button>
      {phoneUrl !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center gap-4 bg-black/70">
          {/* A window of its own, so the page's media queries see a phone's width. */}
          {/* oxlint-disable-next-line react/iframe-missing-sandbox -- it is this same page */}
          <iframe
            title="Phone"
            src={phoneUrl}
            className="h-[min(844px,96svh)] w-[390px] rounded-2xl bg-background shadow-2xl"
          />
          <button
            type="button"
            aria-label="Close phone"
            className="flex size-10 items-center justify-center self-start rounded-full bg-black hover:bg-neutral-800"
            onClick={() => setPhoneUrl(undefined)}
          >
            <XIcon className="size-5" />
          </button>
        </div>
      )}
    </div>
  )
}
