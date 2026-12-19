import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coveredBalcony } from '../../../scripts/sample-data.ts'
import { surfacesOf } from '../index.ts'

test("a balcony's Railings stand along its Open edges at their height, facing into the Room", () => {
  assert.deepEqual(
    surfacesOf(coveredBalcony).filter(surface => surface.term === 'railing'),
    [
      {
        term: 'railing',
        corners: [
          [5500, -1500, 0],
          [2500, -1500, 0],
          [2500, -1500, 1000],
          [5500, -1500, 1000]
        ],
        holes: []
      },
      {
        term: 'railing',
        corners: [
          [5500, 0, 0],
          [5500, -1500, 0],
          [5500, -1500, 1000],
          [5500, 0, 1000]
        ],
        holes: []
      },
      {
        term: 'railing',
        corners: [
          [2500, -1500, 0],
          [2500, 0, 0],
          [2500, 0, 1000],
          [2500, -1500, 1000]
        ],
        holes: []
      }
    ]
  )
})
