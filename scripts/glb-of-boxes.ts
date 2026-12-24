import { Document, NodeIO } from '@gltf-transform/core'
import { EXTTextureWebP, KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'

/** A box of a model, in metres along glTF's axes, with its colour as red, green and blue from 0 to 1, linear. */
export interface ModelBox {
  min: [number, number, number]
  max: [number, number, number]
  colour: [number, number, number]
}

/**
 * The corners of each face of a box, counterclockwise seen from outside, by index: 1 is +x, 2 is +y and 4 is +z, so
 * corner 0 lies at the box's minimum and corner 7 at its maximum.
 */
const faces = [
  [0, 4, 6, 2],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 6, 7, 3],
  [0, 2, 3, 1],
  [4, 5, 7, 6]
]

/** A white WebP image of one pixel, lossless, as `cwebp -lossless` writes it. */
const whitePixel = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=', 'base64')

/** One box of the width, height and depth in millimetres, as glTF's x, y and z in metres, standing on y = 0. */
export const boxOfSize = (width: number, height: number, depth: number): ModelBox => ({
  min: [-width / 2000, 0, -depth / 2000],
  max: [width / 2000, height / 1000, depth / 2000],
  colour: [0.5, 0.5, 0.5]
})

/**
 * A document holding each box as a mesh of its own, in a material of its colour, textured with the WebP image if one is
 * given, each box's corners mapped onto the image's.
 */
const documentOfBoxes = (boxes: ModelBox[], webpTexture?: Uint8Array): Document => {
  const document = new Document()
  const buffer = document.createBuffer()
  const scene = document.createScene()
  for (const { min, max, colour } of boxes) {
    const corners = Array.from({ length: 8 }, (_, i) => [0, 1, 2].map(axis => ((i >> axis) & 1 ? max : min)[axis] ?? 0))
    const position = document
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(corners.flat()))
      .setBuffer(buffer)
    const indices = document
      .createAccessor()
      .setType('SCALAR')
      .setArray(new Uint16Array(faces.flatMap(([a = 0, b = 0, c = 0, d = 0]) => [a, b, c, a, c, d])))
      .setBuffer(buffer)
    const material = document
      .createMaterial()
      .setBaseColorFactor([...colour, 1])
      // glTF reads a missing factor as 1, full metal, which hardly reflects the 3D views' ambient light.
      .setMetallicFactor(0)
    const primitive = document
      .createPrimitive()
      .setAttribute('POSITION', position)
      .setIndices(indices)
      .setMaterial(material)
    if (webpTexture) {
      material.setBaseColorTexture(document.createTexture().setImage(webpTexture).setMimeType('image/webp'))
      primitive.setAttribute(
        'TEXCOORD_0',
        document
          .createAccessor()
          .setType('VEC2')
          .setArray(new Float32Array(corners.flatMap(([x = 0, y = 0]) => [x === min[0] ? 0 : 1, y === min[1] ? 0 : 1])))
          .setBuffer(buffer)
      )
    }
    scene.addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)))
  }
  document.getRoot().setDefaultScene(scene)
  return document
}

/** A GLB holding each box as a mesh of its own, in a material of its colour. */
export const glbOfBoxes = (boxes: ModelBox[]): Promise<Uint8Array> => new NodeIO().writeBinary(documentOfBoxes(boxes))

/**
 * A GLB of the boxes as a maker may publish one: its geometry compressed with Draco and each material textured with a
 * WebP image, both extensions listed as required.
 */
export const dracoWebpGlbOfBoxes = async (boxes: ModelBox[]): Promise<Uint8Array> => {
  const document = documentOfBoxes(boxes, whitePixel)
  document.createExtension(KHRDracoMeshCompression).setRequired(true)
  document.createExtension(EXTTextureWebP).setRequired(true)
  return new NodeIO()
    .registerExtensions([KHRDracoMeshCompression, EXTTextureWebP])
    .registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule() })
    .writeBinary(document)
}
