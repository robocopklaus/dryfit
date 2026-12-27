/** Pins how `comparePlanLabels` tells the labels a Plan lost and gained; `screenshot-serve.test.ts` pins which ones one shows. */
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { newDirectory } from './new-directory.ts'
import { comparePlanLabels } from './plan-labels.ts'

/** Writes the labels of each Plan, by its image's name without `.png`, into a new directory, as a run does. */
const directoryWith = (plans: Record<string, string[]>): string => {
  const directory = newDirectory()
  for (const [name, labels] of Object.entries(plans))
    writeFileSync(join(directory, `${name}.labels.json`), JSON.stringify(labels))
  return directory
}

test('tells what each Plan lost and gained, a label counted as often as it shows', () => {
  const before = directoryWith({ same: ['3.20', '3.20'], fewer: ['3.20', '3.20', 'Bed'], other: ['1.00'] })
  const after = directoryWith({ same: ['3.20', '3.20'], fewer: ['3.20'], other: ['1.01'] })

  assert.deepEqual(comparePlanLabels(before, after, ['fewer.png', 'other.png', 'room.png', 'same.png']), {
    count: 3,
    changes: [
      { name: 'fewer', lost: ['3.20', 'Bed'], gained: [] },
      { name: 'other', lost: ['1.00'], gained: ['1.01'] }
    ]
  })
})

test('a Plan with labels in one run only lost or gained them all', () => {
  const [labelled, unlabelled] = [directoryWith({ plan: ['3.20', 'Bed'] }), directoryWith({})]

  assert.deepEqual(comparePlanLabels(labelled, unlabelled, ['plan.png']), {
    count: 1,
    changes: [{ name: 'plan', lost: ['3.20', 'Bed'], gained: [] }]
  })
  assert.deepEqual(comparePlanLabels(unlabelled, labelled, ['plan.png']), {
    count: 1,
    changes: [{ name: 'plan', lost: [], gained: ['3.20', 'Bed'] }]
  })
})
