import { Edges } from '@react-three/drei'
import { useLoader, useThree } from '@react-three/fiber'
import { type ReactNode, Suspense, useLayoutEffect, useMemo, useReducer } from 'react'
import { Box3, Shape, Vector2 } from 'three'
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { PieceBox, SavedProduct } from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { FlatMesh, tokenColour } from './-surfaces-view.tsx'

interface PieceBoxMeshProps {
  readonly box: PieceBox
  readonly isFitting: boolean
  /** Whether its faces show, or only its edges, as around a model. */
  readonly isFilled: boolean
}

/**
 * A Piece's box, raised from its corners seen from above, or what the Ceiling leaves of it for a Product cut to it, in
 * its Product's colour, one that does not fit glowing and edged in the colour of a conflict.
 */
const PieceBoxMesh = ({ box: { product, corners, bottom, top, cutFaces }, isFitting, isFilled }: PieceBoxMeshProps) => {
  const conflictColour = tokenColour('conflict')
  const look = (
    <>
      {/* Pushed back as the surfaces are, so the edges on top of it do not flicker. */}
      <meshStandardMaterial
        visible={isFilled}
        color={product.colour ?? tokenColour('neutral')}
        emissive={conflictColour}
        emissiveIntensity={isFitting ? 0 : 0.5}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
      <Edges color={isFitting ? tokenColour('edge') : conflictColour} lineWidth={isFitting ? 1 : 3} />
    </>
  )
  if (cutFaces)
    return cutFaces.map((face, i) => (
      <FlatMesh key={i} polygon={face}>
        {look}
      </FlatMesh>
    ))
  return (
    <mesh position={[0, 0, bottom]}>
      <extrudeGeometry
        args={[new Shape(corners.map(([x, y]) => new Vector2(x, y))), { depth: top - bottom, bevelEnabled: false }]}
      />
      {look}
    </mesh>
  )
}

/**
 * Decodes a model's Draco geometry with the decoder in the `three` package, which the page serves from its own origin,
 * as the build takes in each file `DRACO_GLTF_CONFIG` names.
 */
const dracoLoader = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)

interface PieceModelProps {
  /** Where the model loads from. */
  readonly url: string
  readonly box: PieceBox
}

/**
 * The model in the Piece's box, unscaled, glTF's metres made millimetres: its bounds centred on the box seen from above,
 * its bottom on the box's bottom, glTF's y up and its front, towards +z, away from the Piece's edge, so its +x, on its
 * right seen from the front, runs along the box's back towards the edge's first corner.
 */
const PieceModel = ({ url, box: { corners, bottom } }: PieceModelProps) => {
  // Without meshopt, which no model we know needs.
  const { scene } = useLoader(GLTFLoader, url, loader => loader.setDRACOLoader(dracoLoader))
  // A copy for each Piece, as an object stands in one place only, and several Pieces may be the same Product, with the
  // offset that puts its bounds' centre seen from above and its bottom at the origin. The bounds are measured before
  // the copy stands anywhere: three measures them in the world, which would add where it stands once it does.
  const [model, offset] = useMemo(() => {
    const copy = scene.clone()
    const { min, max } = new Box3().setFromObject(copy)
    return [copy, [-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2] satisfies Point3] as const
  }, [scene])
  const [[nearX, nearY] = [0, 0], [farX, farY] = [0, 0]] = corners
  const centre = [0, 1].map(axis => corners.reduce((sum, corner) => sum + (corner[axis] ?? 0), 0) / corners.length)
  return (
    <group
      position={[centre[0] ?? 0, centre[1] ?? 0, bottom]}
      rotation-z={Math.atan2(farY - nearY, farX - nearX) + Math.PI}
    >
      <group rotation-x={Math.PI / 2} scale={1000}>
        <group position={offset}>
          <primitive object={model} />
        </group>
      </group>
    </group>
  )
}

interface LoadingPieceProps {
  /** Adds to how many Pieces' models are loading. */
  readonly addLoading: (change: number) => void
  /** Shows in the model's place. */
  readonly children: ReactNode
}

/** What shows in place of a Piece's model, counted while it does. */
const LoadingPiece = ({ addLoading, children }: LoadingPieceProps) => {
  useLayoutEffect(() => {
    addLoading(1)
    return () => addLoading(-1)
  }, [addLoading])
  return children
}

interface PiecesProps {
  /** The slug of the Home whose Products the Pieces are. */
  readonly homeSlug: string
  readonly boxes: PieceBox<SavedProduct>[]
}

/**
 * Each Piece as its Product's model, its box showing while the model loads, or as its box for a Product without one.
 * One that does not fit is marked in the colour of a conflict: its box glows, and a model's box shows its edges. The 3D
 * view is `aria-busy` until the last model shows, which `openChrome` in `scripts/chrome.ts` waits for.
 */
export const Pieces = ({ homeSlug, boxes }: PiecesProps) => {
  const canvas = useThree(({ gl }) => gl.domElement)
  const [loadingCount, addLoading] = useReducer((count: number, change: number) => count + change, 0)
  const isLoading = loadingCount > 0
  useLayoutEffect(() => {
    if (isLoading) canvas.setAttribute('aria-busy', 'true')
    return () => canvas.removeAttribute('aria-busy')
  }, [canvas, isLoading])
  return boxes.map((box, i) => {
    const isFitting = box.conflicts.length === 0
    const filledBox = <PieceBoxMesh key={i} box={box} isFitting={isFitting} isFilled />
    if (!box.product.hasModel) return filledBox
    return (
      <group key={i}>
        <Suspense fallback={<LoadingPiece addLoading={addLoading}>{filledBox}</LoadingPiece>}>
          <PieceModel url={`/homes/${homeSlug}/products/${box.product.slug}/model`} box={box} />
        </Suspense>
        {!isFitting && <PieceBoxMesh box={box} isFitting={false} isFilled={false} />}
      </group>
    )
  })
}
