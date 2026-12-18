/**
 * `node scripts/sample-sideboard-model.ts`: writes `sample-sideboard.glb` beside this file, the model of the sample
 * Sideboard, 1200 mm wide, 740 mm high and 420 mm deep as glTF has it: a carcass on a recessed base, with two fronts
 * that open on its front, towards +z.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { glbOfBoxes } from './glb-of-boxes.ts'

const oak: [number, number, number] = [0.45, 0.22, 0.1]
const fronts: [number, number, number] = [0.75, 0.5, 0.25]
const base: [number, number, number] = [0.05, 0.05, 0.05]

writeFileSync(
  join(import.meta.dirname, 'sample-sideboard.glb'),
  await glbOfBoxes([
    { min: [-0.58, 0, -0.19], max: [0.58, 0.08, 0.17], colour: base },
    { min: [-0.6, 0.08, -0.21], max: [0.6, 0.74, 0.19], colour: oak },
    { min: [-0.595, 0.09, 0.19], max: [-0.005, 0.73, 0.21], colour: fronts },
    { min: [0.005, 0.09, 0.19], max: [0.595, 0.73, 0.21], colour: fronts }
  ])
)
