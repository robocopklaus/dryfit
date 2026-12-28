import { Edges, useCursor } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { Fragment, type ReactNode, Suspense, useMemo, useState } from 'react'
import { Box3, DoubleSide, Mesh, MeshStandardMaterial, Shape, Vector2 } from 'three'
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { PieceBox, SavedProduct } from '@/domain/index.ts'
import type { Point3 } from '@/lib/geometry/index.ts'
import { Loading } from './-loading.tsx'
import { FlatMesh, tokenColour } from './-surfaces-view.tsx'

interface PieceBoxMeshProps {
  readonly box: PieceBox
  readonly isFitting: boolean
  readonly isPicked: boolean
  /** Whether its faces show, or only its edges, as around a model. */
  readonly isFilled: boolean
}

/**
 * A Piece's box, raised from its corners seen from above, or what the Ceiling leaves of it for a Product cut to it, in
 * its Product's colour, one that does not fit glowing and edged in the colour of a conflict. The one picked is in the
 * ruler's yellow and does not glow, so its edges alone tell that it does not fit.
 */
const PieceBoxMesh = ({
  box: { product, corners, bottom, top, cutFaces },
  isFitting,
  isPicked,
  isFilled
}: PieceBoxMeshProps) => {
  const conflictColour = tokenColour('conflict')
  const look = (
    <>
      {/* Pushed back as the surfaces are, so the edges on top of it do not flicker. */}
      <meshStandardMaterial
        visible={isFilled}
        color={isPicked ? tokenColour('rulerYellow') : (product.colour ?? tokenColour('neutral'))}
        emissive={conflictColour}
        emissiveIntensity={isFitting || isPicked ? 0 : 0.5}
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
  readonly isPicked: boolean
}

/**
 * The model in the Piece's box, unscaled, glTF's metres made millimetres: its bounds centred on the box seen from above,
 * its bottom on the box's bottom, glTF's y up and its front, towards +z, away from the Piece's edge, so its +x, on its
 * right seen from the front, runs along the box's back towards the edge's first corner. That of the Piece picked is in the
 * ruler's yellow all over.
 */
const PieceModel = ({ url, box: { corners, bottom }, isPicked }: PieceModelProps) => {
  // Without meshopt, which no model we know needs.
  const { scene } = useLoader(GLTFLoader, url, loader => loader.setDRACOLoader(dracoLoader))
  // A copy for each Piece, as an object stands in one place only, and several Pieces may be the same Product, with the
  // offset that puts its bounds' centre seen from above and its bottom at the origin. The bounds are measured before
  // the copy stands anywhere: three measures them in the world, which would add where it stands once it does.
  const [model, offset] = useMemo(() => {
    const copy = scene.clone()
    if (isPicked) {
      // From both sides, as a model may show the back of a face.
      const yellow = new MeshStandardMaterial({ color: tokenColour('rulerYellow'), side: DoubleSide })
      copy.traverse(part => {
        if (part instanceof Mesh) part.material = yellow
      })
    }
    const { min, max } = new Box3().setFromObject(copy)
    return [copy, [-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2] satisfies Point3] as const
  }, [scene, isPicked])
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

interface ClickableProps {
  readonly onClick: () => void
  readonly children: ReactNode
}

/** Takes a click on what it draws, and changes the pointer over it, where nothing nearer to the camera takes them. */
const Clickable = ({ onClick, children }: ClickableProps) => {
  const [isHovered, setIsHovered] = useState(false)
  useCursor(isHovered)
  return (
    <group
      onClick={event => {
        event.stopPropagation()
        onClick()
      }}
      onPointerOver={event => {
        event.stopPropagation()
        setIsHovered(true)
      }}
      onPointerOut={() => setIsHovered(false)}
    >
      {children}
    </group>
  )
}

interface PiecesProps {
  /** The slug of the Home whose Products the Pieces are. */
  readonly homeSlug: string
  readonly boxes: PieceBox<SavedProduct>[]
  /** The one of the boxes whose Piece is picked. */
  readonly picked?: PieceBox | undefined
  /** Takes a click on a Piece; without it a Piece takes none. */
  readonly onClick?: (box: PieceBox) => void
}

/**
 * Each Piece as its Product's model, its box showing while the model loads, or as its box for a Product without one.
 * One that does not fit is marked in the colour of a conflict: its box glows, and a model's box shows its edges. The one
 * picked is in the ruler's yellow, with the edges of one that does not fit.
 */
export const Pieces = ({ homeSlug, boxes, picked, onClick }: PiecesProps) => {
  return boxes.map((box, i) => {
    const isFitting = box.conflicts.length === 0
    const isPicked = box === picked
    const filledBox = <PieceBoxMesh box={box} isFitting={isFitting} isPicked={isPicked} isFilled />
    const drawn = box.product.hasModel ? (
      <Suspense fallback={<Loading>{filledBox}</Loading>}>
        <PieceModel url={`/homes/${homeSlug}/products/${box.product.slug}/model`} box={box} isPicked={isPicked} />
      </Suspense>
    ) : (
      filledBox
    )
    return (
      <Fragment key={i}>
        {onClick ? <Clickable onClick={() => onClick(box)}>{drawn}</Clickable> : drawn}
        {/* It takes no click, as its faces do not show. */}
        {box.product.hasModel && !isFitting && (
          <PieceBoxMesh box={box} isFitting={false} isPicked={isPicked} isFilled={false} />
        )}
      </Fragment>
    )
  })
}
