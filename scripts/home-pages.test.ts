import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { WholeHome } from '../src/domain/index.ts'
import { pagesOf } from './home-pages.ts'
import { kitchen } from './sample-data.ts'
import { pantry } from './sample-furnishings.ts'
import { sampleHome } from './sample-home.ts'

/** The path and name of each of the Home's pages, as `pnpm seed` prints them. */
const linesOf = (home: WholeHome): string[] => pagesOf(home).map(({ path, name }) => `${path} ${name}`)

test('the pages of the sample Home, each Storey’s followed by its Rooms’, and empty where a Room has a Chosen Furnishing', () => {
  assert.deepEqual(linesOf(sampleHome), [
    '/homes/sample-home Sample home',
    '/homes/sample-home?empty=true Sample home empty',
    '/homes/sample-home/storeys/cellar Cellar',
    '/homes/sample-home/storeys/cellar?view=plan Cellar plan',
    '/homes/sample-home/storeys/cellar/rooms/storage-room Storage room',
    '/homes/sample-home/storeys/cellar/rooms/storage-room?view=plan Storage room plan',
    '/homes/sample-home/storeys/ground-floor Ground floor',
    '/homes/sample-home/storeys/ground-floor?view=plan Ground floor plan',
    '/homes/sample-home/storeys/ground-floor?empty=true Ground floor empty',
    '/homes/sample-home/storeys/ground-floor?view=plan&empty=true Ground floor plan empty',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen Kitchen',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan Kitchen plan',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=pantry Kitchen with Pantry',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=pantry Kitchen plan with Pantry',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=pantry&piece=1 Kitchen with Pantry piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=pantry&piece=1 Kitchen plan with Pantry piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=small-table Kitchen with Small table',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=small-table Kitchen plan with Small table',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=small-table&piece=2 Kitchen with Small table piece 2',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=small-table&piece=2 Kitchen plan with Small table piece 2',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=tight-pantry Kitchen with Tight pantry',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=tight-pantry Kitchen plan with Tight pantry',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?furnishing=tight-pantry&piece=3 Kitchen with Tight pantry piece 3',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=tight-pantry&piece=3 Kitchen plan with Tight pantry piece 3',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony Balcony',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony?view=plan Balcony plan',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony?furnishing=bench Balcony with Bench',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony?view=plan&furnishing=bench Balcony plan with Bench',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony?furnishing=bench&piece=1 Balcony with Bench piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/balcony?view=plan&furnishing=bench&piece=1 Balcony plan with Bench piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room Living room',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan Living room plan',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?furnishing=stove-shelf Living room with Stove shelf',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan&furnishing=stove-shelf Living room plan with Stove shelf',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?furnishing=stove-shelf&piece=1 Living room with Stove shelf piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan&furnishing=stove-shelf&piece=1 Living room plan with Stove shelf piece 1',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?furnishing=summer-seating Living room with Summer seating',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan&furnishing=summer-seating Living room plan with Summer seating',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?furnishing=summer-seating&piece=2 Living room with Summer seating piece 2',
    '/homes/sample-home/storeys/ground-floor/rooms/living-room?view=plan&furnishing=summer-seating&piece=2 Living room plan with Summer seating piece 2',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen-diner Kitchen-diner',
    '/homes/sample-home/storeys/ground-floor/rooms/kitchen-diner?view=plan Kitchen-diner plan',
    '/homes/sample-home/storeys/attic Attic',
    '/homes/sample-home/storeys/attic?view=plan Attic plan',
    '/homes/sample-home/storeys/attic?empty=true Attic empty',
    '/homes/sample-home/storeys/attic?view=plan&empty=true Attic plan empty',
    '/homes/sample-home/storeys/attic/rooms/study Study',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan Study plan',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=sideboards Study with Sideboards',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=sideboards Study plan with Sideboards',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=sideboards&piece=1 Study with Sideboards piece 1',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=sideboards&piece=1 Study plan with Sideboards piece 1',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=reading-corner Study with Reading corner',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=reading-corner Study plan with Reading corner',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=reading-corner&piece=3 Study with Reading corner piece 3',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=reading-corner&piece=3 Study plan with Reading corner piece 3',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=wardrobes Study with Wardrobes',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=wardrobes Study plan with Wardrobes',
    '/homes/sample-home/storeys/attic/rooms/study?furnishing=wardrobes&piece=2 Study with Wardrobes piece 2',
    '/homes/sample-home/storeys/attic/rooms/study?view=plan&furnishing=wardrobes&piece=2 Study plan with Wardrobes piece 2',
    '/homes/sample-home/storeys/attic/rooms/bedroom Bedroom',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan Bedroom plan',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=side-tables Bedroom with Side tables',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=side-tables Bedroom plan with Side tables',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=side-tables&piece=3 Bedroom with Side tables piece 3',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=side-tables&piece=3 Bedroom plan with Side tables piece 3',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=tight-bedroom Bedroom with Tight bedroom',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=tight-bedroom Bedroom plan with Tight bedroom',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=tight-bedroom&piece=4 Bedroom with Tight bedroom piece 4',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=tight-bedroom&piece=4 Bedroom plan with Tight bedroom piece 4',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=window-seat Bedroom with Window seat',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=window-seat Bedroom plan with Window seat',
    '/homes/sample-home/storeys/attic/rooms/bedroom?furnishing=window-seat&piece=2 Bedroom with Window seat piece 2',
    '/homes/sample-home/storeys/attic/rooms/bedroom?view=plan&furnishing=window-seat&piece=2 Bedroom plan with Window seat piece 2'
  ])
})

test('a Home whose Rooms have no Chosen Furnishing, though one has a Furnishing, has no empty page', () => {
  const home: WholeHome = {
    name: 'Bare home',
    storeys: [
      { name: 'Attic', elevation: 5600, rooms: [] },
      { name: 'Ground floor', elevation: 0, rooms: [{ ...kitchen, furnishings: [pantry] }] },
      { name: 'First floor', elevation: 2800, rooms: [] }
    ]
  }

  assert.deepEqual(linesOf(home), [
    '/homes/bare-home Bare home',
    '/homes/bare-home/storeys/attic Attic',
    '/homes/bare-home/storeys/attic?view=plan Attic plan',
    '/homes/bare-home/storeys/ground-floor Ground floor',
    '/homes/bare-home/storeys/ground-floor?view=plan Ground floor plan',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen Kitchen',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen?view=plan Kitchen plan',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen?furnishing=pantry Kitchen with Pantry',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=pantry Kitchen plan with Pantry',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen?furnishing=pantry&piece=1 Kitchen with Pantry piece 1',
    '/homes/bare-home/storeys/ground-floor/rooms/kitchen?view=plan&furnishing=pantry&piece=1 Kitchen plan with Pantry piece 1',
    '/homes/bare-home/storeys/first-floor First floor',
    '/homes/bare-home/storeys/first-floor?view=plan First floor plan'
  ])
})
