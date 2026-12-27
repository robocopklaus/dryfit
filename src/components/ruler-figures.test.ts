import assert from 'node:assert/strict'
import test from 'node:test'
import { hingesOf, rulerFigures } from './ruler-figures.ts'

/** How far apart two hinges may lie and still count as one, in lengths of a segment. */
const rounding = 1e-9

for (const [name, directions] of Object.entries(rulerFigures))
  test(`the ${name} is nine segments of one length`, () => {
    const hinges = hingesOf(directions)
    const lengths = hinges
      .slice(1)
      .map(({ x, y }, i) => Math.hypot(x - (hinges[i]?.x ?? NaN), y - (hinges[i]?.y ?? NaN)))
    assert.equal(lengths.length, 9)
    assert.deepEqual(
      lengths.filter(length => !(Math.abs(length - 1) < rounding)),
      []
    )
  })

test('the house closes', () => {
  const hinges = hingesOf(rulerFigures.house)
  const [first, last] = [hinges[0], hinges.at(-1)]
  assert.ok(first && last && Math.hypot(last.x - first.x, last.y - first.y) < rounding)
})
