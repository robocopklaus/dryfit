import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { getBounds, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'
import type { z } from 'zod'
import type { Product } from '../src/domain/index.ts'

/**
 * How far a model may measure off its Product, in millimetres: makers round their sizes by a few, while a model in
 * metres where millimetres were meant is a thousand times off (ADR 0004).
 */
const maxSizeDifference = 10

/** The models of a Home's Products, or what keeps them from being saved. */
export interface ProductModels {
  /** The bytes of each Product's model, in the order of the Products, undefined for one without. */
  models: (Uint8Array<ArrayBuffer> | undefined)[]
  /** Each model that is missing, is no GLB or does not measure its Product, at its Product's `model`. */
  issues: z.core.$ZodIssue[]
}

/** A length in millimetres as the issues print it, to a hundredth. */
const formatLength = (length: number): string => String(Math.round(length * 100) / 100)

/** A model's size in millimetres: its bounds along glTF's x, y and z, in metres as glTF has them. */
export interface ModelSize {
  width: number
  height: number
  depth: number
}

/**
 * Measures a GLB, compressed or not, reading the extensions the Room's page reads, such as Draco geometry and WebP
 * textures: all but KTX2 textures, which it has no loader for, so one that needs them fails, as does Meshopt geometry
 * for want of a decoder, as on the page. It measures the default scene, or the first without one.
 */
export const measureModel = async (bytes: Uint8Array): Promise<ModelSize> => {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS.filter(extension => extension !== KHRTextureBasisu))
    .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
  const root = (await io.readBinary(bytes)).getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  const { min, max } = scene ? getBounds(scene) : { min: [0, 0, 0], max: [0, 0, 0] }
  const [width = 0, height = 0, depth = 0] = [0, 1, 2].map(axis => ((max[axis] ?? 0) - (min[axis] ?? 0)) * 1000)
  return { width, height, depth }
}

/**
 * Reads the model of each Product, resolving its path against the directory, and checks it is a GLB, compressed or
 * not, whose bounds measure the Product's width along x, height along y and depth along z within 10 mm.
 */
export const readModels = async (products: Product[], directory: string): Promise<ProductModels> => {
  // For each Product, its model's bytes, or what is wrong with them.
  const results = await Promise.all(
    products.map(async ({ model, width, height, depth }): Promise<Uint8Array<ArrayBuffer> | string | undefined> => {
      if (model === undefined) return undefined
      try {
        const bytes = await readFile(resolve(directory, model))
        const size = await measureModel(bytes)
        const measured = [size.width, size.height, size.depth]
        const expected = [width, height, depth]
        if (measured.every((length, axis) => Math.abs(length - (expected[axis] ?? 0)) <= maxSizeDifference))
          return bytes
        return (
          `The model measures ${measured.map(formatLength).join(' × ')} mm (width × height × depth), more than ` +
          `${maxSizeDifference} mm off its Product’s ${expected.join(' × ')} mm`
        )
      } catch (error) {
        return String(error)
      }
    })
  )
  return {
    models: results.map(result => (typeof result === 'string' ? undefined : result)),
    issues: results.flatMap((result, i): z.core.$ZodIssue[] =>
      typeof result === 'string'
        ? [{ code: 'custom', path: ['products', i, 'model'], message: result, input: products[i]?.model }]
        : []
    )
  }
}
