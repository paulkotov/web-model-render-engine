import * as THREE from 'three'
import type { ResolvedGeometry, ResolvedScene } from '../data/resolvedScene'
import type { Material } from '../data/sceneV2'
import { documentToEngineMatrix } from './coordinateSystem'

export type LoadGltf = (uri: string) => Promise<THREE.Object3D>

/** Geometry + transform relative to the model root, used to draw overlays. */
export type ElementPartInstance = {
  geometry: THREE.BufferGeometry
  matrix: THREE.Matrix4
}

export type BuiltModel = {
  /** Carries the document → engine (meters, Y-up) conversion. */
  root: THREE.Group
  pickables: THREE.Object3D[]
  warnings: string[]
  drawCalls: number
  partsOf: (elementIndex: number) => ElementPartInstance[]
  dispose: () => void
}

type Batch = { geometryId: string; materialId: string; elements: number[] }

/**
 * Scene → Three.js objects. Every (geometry, material) pair becomes one draw
 * call: an `InstancedMesh` when several elements share it, a `Mesh` otherwise.
 */
export async function buildModel(
  scene: ResolvedScene,
  options: { loadGltf: LoadGltf },
): Promise<BuiltModel> {
  const root = new THREE.Group()
  root.name = 'model-root'
  root.matrixAutoUpdate = false
  root.matrix.copy(documentToEngineMatrix(scene.coordinateSystem))

  const warnings: string[] = []
  const pickables: THREE.Object3D[] = []
  const geometries = new Map<string, THREE.BufferGeometry>()
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const batches = new Map<string, Batch>()
  const gltfUses: Array<{ elementIndex: number; geometryId: string }> = []

  scene.elements.forEach((element, elementIndex) => {
    for (const { geometryId, materialId } of element.parts) {
      if (scene.geometries.get(geometryId)!.kind === 'gltf') {
        gltfUses.push({ elementIndex, geometryId })
        continue
      }
      const key = `${geometryId}\u0000${materialId}`
      let batch = batches.get(key)
      if (!batch) {
        batch = { geometryId, materialId, elements: [] }
        batches.set(key, batch)
      }
      batch.elements.push(elementIndex)
    }
  })

  const getGeometry = (id: string): THREE.BufferGeometry => {
    let geometry = geometries.get(id)
    if (!geometry) {
      geometry = createGeometry(scene.geometries.get(id)!)
      geometries.set(id, geometry)
    }
    return geometry
  }

  const getMaterial = (id: string): THREE.MeshStandardMaterial => {
    let material = materials.get(id)
    if (!material) {
      material = createMaterial(scene.materials.get(id)!)
      materials.set(id, material)
    }
    return material
  }

  const scratch = new THREE.Matrix4()
  for (const batch of batches.values()) {
    const geometry = getGeometry(batch.geometryId)
    const material = getMaterial(batch.materialId)
    let object: THREE.Mesh
    if (batch.elements.length === 1) {
      object = new THREE.Mesh(geometry, material)
      object.matrix.fromArray(scene.elements[batch.elements[0]!]!.matrix)
    } else {
      const instanced = new THREE.InstancedMesh(geometry, material, batch.elements.length)
      batch.elements.forEach((elementIndex, i) => {
        instanced.setMatrixAt(i, scratch.fromArray(scene.elements[elementIndex]!.matrix))
      })
      instanced.instanceMatrix.needsUpdate = true
      instanced.computeBoundingBox()
      instanced.computeBoundingSphere()
      object = instanced
    }
    object.matrixAutoUpdate = false
    object.castShadow = !material.transparent
    object.receiveShadow = true
    object.userData.elementIndices = Int32Array.from(batch.elements)
    root.add(object)
    pickables.push(object)
  }

  const gltfAssets = await loadGltfAssets(gltfUses, scene, options.loadGltf, warnings)
  const gltfObjects = new Map<number, THREE.Object3D[]>()
  for (const { elementIndex, geometryId } of gltfUses) {
    const asset = gltfAssets.get(geometryId)
    if (!asset) continue
    const instance = asset.clone(true)
    instance.matrixAutoUpdate = false
    instance.matrix.fromArray(scene.elements[elementIndex]!.matrix)
    instance.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return
      child.castShadow = true
      child.receiveShadow = true
      child.userData.elementIndices = Int32Array.of(elementIndex)
      pickables.push(child)
    })
    root.add(instance)
    const list = gltfObjects.get(elementIndex)
    if (list) list.push(instance)
    else gltfObjects.set(elementIndex, [instance])
  }

  root.updateMatrixWorld(true)

  const partsOf = (elementIndex: number): ElementPartInstance[] => {
    const element = scene.elements[elementIndex]
    if (!element) return []
    const parts: ElementPartInstance[] = []
    for (const { geometryId } of element.parts) {
      const geometry = geometries.get(geometryId)
      if (geometry) {
        parts.push({ geometry, matrix: new THREE.Matrix4().fromArray(element.matrix) })
      }
    }
    for (const instance of gltfObjects.get(elementIndex) ?? []) {
      instance.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (mesh.isMesh) parts.push({ geometry: mesh.geometry, matrix: matrixRelativeTo(mesh, root) })
      })
    }
    return parts
  }

  const dispose = (): void => {
    geometries.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    gltfAssets.forEach((asset) => disposeObjectTree(asset))
    root.clear()
  }

  return { root, pickables, warnings, drawCalls: pickables.length, partsOf, dispose }
}

/** Element index under a raycast hit, or null. */
export function elementIndexOf(hit: THREE.Intersection): number | null {
  const indices = hit.object.userData.elementIndices as Int32Array | undefined
  if (!indices) return null
  return indices[hit.instanceId ?? 0] ?? null
}

function createGeometry(source: ResolvedGeometry): THREE.BufferGeometry {
  if (source.kind === 'box') return new THREE.BoxGeometry(...source.size)
  if (source.kind === 'gltf') throw new Error('glTF geometry is loaded separately')

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(source.positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(source.indices, 1))
  if (source.normals) geometry.setAttribute('normal', new THREE.BufferAttribute(source.normals, 3))
  else geometry.computeVertexNormals()
  if (source.uvs) geometry.setAttribute('uv', new THREE.BufferAttribute(source.uvs, 2))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function createMaterial(source: Material): THREE.MeshStandardMaterial {
  const opacity = source.opacity ?? 1
  const transparent = opacity < 1
  return new THREE.MeshStandardMaterial({
    name: source.name,
    color: new THREE.Color(source.color),
    roughness: source.roughness ?? 0.7,
    metalness: source.metalness ?? 0.05,
    opacity,
    transparent,
    depthWrite: !transparent,
    side: source.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  })
}

async function loadGltfAssets(
  uses: Array<{ geometryId: string }>,
  scene: ResolvedScene,
  loadGltf: LoadGltf,
  warnings: string[],
): Promise<Map<string, THREE.Object3D>> {
  const assets = new Map<string, THREE.Object3D>()
  const ids = [...new Set(uses.map((u) => u.geometryId))]
  await Promise.all(
    ids.map(async (id) => {
      const source = scene.geometries.get(id)
      if (source?.kind !== 'gltf') return
      try {
        assets.set(id, await loadGltf(source.uri))
      } catch (error) {
        const count = uses.filter((u) => u.geometryId === id).length
        const reason = error instanceof Error ? error.message : String(error)
        warnings.push(`glTF "${id}" failed to load (${count} parts not drawn): ${reason}`)
      }
    }),
  )
  return assets
}

function matrixRelativeTo(object: THREE.Object3D, ancestor: THREE.Object3D): THREE.Matrix4 {
  const chain: THREE.Object3D[] = []
  for (let o: THREE.Object3D | null = object; o && o !== ancestor; o = o.parent) chain.push(o)
  const result = new THREE.Matrix4()
  for (let i = chain.length - 1; i >= 0; i--) {
    const o = chain[i]!
    if (o.matrixAutoUpdate) o.updateMatrix()
    result.multiply(o.matrix)
  }
  return result
}

export function disposeObjectTree(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh
    mesh.geometry?.dispose()
    const material = mesh.material
    if (!material) return
    for (const m of Array.isArray(material) ? material : [material]) {
      for (const value of Object.values(m)) {
        if ((value as THREE.Texture | null)?.isTexture) (value as THREE.Texture).dispose()
      }
      m.dispose()
    }
  })
}
