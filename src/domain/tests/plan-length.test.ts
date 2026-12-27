import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony, kitchenDiner, livingRoom } from '../../../scripts/sample-data.ts'
import { planLengthsOf, type Room } from '../index.ts'

/** Each length the Room's Plan shows as a line: its kind, the ends of its segment, and ≈ where it is Unmeasured. */
const lengthsOf = (room: Room): string[] =>
  planLengthsOf(room).map(
    ({ kind, segment: [from, to], isUnmeasured }) => `${kind} ${from.join()} to ${to.join()}${isUnmeasured ? ' ≈' : ''}`
  )

test("the Balcony's Open edges and its Wall broken by the Door show their lengths, none of them Unmeasured", () => {
  assert.deepEqual(lengthsOf(coveredBalcony), [
    'openEdge 2500,-1500 to 5500,-1500',
    'openEdge 5500,-1500 to 5500,0',
    'brokenWall 5500,0 to 2500,0',
    'opening 4500,0 to 3600,0',
    'stretch 5500,0 to 4500,0',
    'stretch 3600,0 to 2500,0',
    'openEdge 2500,0 to 2500,-1500',
    // The left column's edges, but not the one along the Footprint, and then the right column's.
    'fixtureEdge 2500,-480 to 2620,-480',
    'fixtureEdge 2620,-480 to 2620,-600',
    'fixtureEdge 2620,-600 to 2500,-600',
    'fixtureEdge 5380,-480 to 5500,-480',
    'fixtureEdge 5500,-600 to 5380,-600',
    'fixtureEdge 5380,-600 to 5380,-480'
  ])
})

test("the Living room's Unmeasured Door marks its width and the Stretches beside it, and its Unmeasured Plinth its own edges alone", () => {
  assert.deepEqual(lengthsOf(livingRoom), [
    'brokenWall 0,0 to 6000,0',
    'opening 3600,0 to 4500,0',
    'stretch 0,0 to 3600,0',
    'stretch 4500,0 to 6000,0',
    'unbrokenWall 6000,0 to 6000,3000',
    'unbrokenWall 6000,3000 to 3500,3000',
    'unbrokenWall 3500,3000 to 3500,5000',
    'brokenWall 3500,5000 to 0,5000',
    'opening 3000,5000 to 1800,5000 ≈',
    'stretch 3500,5000 to 3000,5000 ≈',
    'stretch 1800,5000 to 0,5000 ≈',
    'unbrokenWall 0,5000 to 0,0',
    // The chimney's edges, the Stair's and the Plinth's.
    'fixtureEdge 2500,2400 to 2500,2000',
    'fixtureEdge 2500,2000 to 2000,2000',
    'fixtureEdge 2000,2000 to 2000,2400',
    'fixtureEdge 400,4800 to 1400,4800',
    'fixtureEdge 1400,4800 to 1400,3600',
    'fixtureEdge 1400,3600 to 400,3600',
    'fixtureEdge 400,3600 to 400,4800',
    'fixtureEdge 1900,2900 to 2600,2900 ≈',
    'fixtureEdge 2600,2900 to 2600,2400 ≈',
    'fixtureEdge 1900,2400 to 1900,2900 ≈'
  ])
})

test("the Kitchen-diner's Unmeasured Footprint marks its edges and its Stretches, but not its Door's width", () => {
  assert.deepEqual(lengthsOf(kitchenDiner), [
    'brokenWall 6000,2800 to 9200,2800 ≈',
    'opening 8000,2800 to 8900,2800',
    'stretch 6000,2800 to 8000,2800 ≈',
    'stretch 8900,2800 to 9200,2800 ≈',
    'unbrokenWall 9200,2800 to 9200,6000 ≈',
    'unbrokenWall 9200,6000 to 6000,6000 ≈',
    'unbrokenWall 6000,6000 to 6000,2800 ≈'
  ])
})
