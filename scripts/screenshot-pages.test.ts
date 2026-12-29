import assert from 'node:assert/strict'
import { test } from 'node:test'
import { slugOf } from '../src/domain/index.ts'
import { pagesOf } from './home-pages.ts'
import { storageRoom } from './sample-cellar.ts'
import { sampleHome } from './sample-home.ts'
import { sampleHomeWith } from './sample-home-with.ts'
import { pagesToScreenshot } from './screenshot-pages.ts'

/** The pages of the sample Home with a Kitchen on two Storeys. */
const twoKitchens = pagesOf(sampleHomeWith([storageRoom, { name: 'Kitchen' }]))

test('each page of two Rooms of one Name takes the image name its path gives, and every other page keeps its own', () => {
  const imageNames = pagesToScreenshot(twoKitchens, true).map(({ imageName }) => imageName)

  assert.equal(new Set(imageNames).size, imageNames.length)
  assert.deepEqual(imageNames, [
    'homes',
    ...twoKitchens.map(
      ({ name, path }) =>
        ({
          '/homes/sample-home/storeys/cellar/rooms/kitchen': 'homes-sample-home-storeys-cellar-rooms-kitchen',
          '/homes/sample-home/storeys/cellar/rooms/kitchen?view=plan':
            'homes-sample-home-storeys-cellar-rooms-kitchen-view-plan',
          '/homes/sample-home/storeys/ground-floor/rooms/kitchen':
            'homes-sample-home-storeys-ground-floor-rooms-kitchen',
          '/homes/sample-home/storeys/ground-floor/rooms/kitchen?view=plan':
            'homes-sample-home-storeys-ground-floor-rooms-kitchen-view-plan'
        })[path] ?? slugOf(name)
    ),
    'page-not-found'
  ])
  assert.ok(imageNames.includes('kitchen-with-pantry'))
})

test('a part picks pages by their image names, which stay as in a run of every page', () => {
  assert.deepEqual(pagesToScreenshot(twoKitchens, true, ['cellar-rooms', 'page-not']), [
    {
      imageName: 'homes-sample-home-storeys-cellar-rooms-kitchen',
      path: '/homes/sample-home/storeys/cellar/rooms/kitchen',
      status: 200
    },
    {
      imageName: 'homes-sample-home-storeys-cellar-rooms-kitchen-view-plan',
      path: '/homes/sample-home/storeys/cellar/rooms/kitchen?view=plan',
      status: 200
    },
    { imageName: 'page-not-found', path: '/homes/no-such-home', status: 404 }
  ])
})

test('the start page is taken only with several Homes, and its image name stays its own beside a Home named as it', () => {
  const pages = pagesOf({ ...sampleHome, name: 'Homes', storeys: [] })
  const imageNames = (hasSeveralHomes: boolean): string[] =>
    pagesToScreenshot(pages, hasSeveralHomes).map(({ imageName }) => imageName)

  assert.deepEqual(imageNames(true), ['homes', 'homes-homes', 'page-not-found'])
  assert.deepEqual(imageNames(false), ['homes-homes', 'page-not-found'])
})
