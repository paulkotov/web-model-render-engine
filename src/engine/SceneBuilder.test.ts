import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { resolveScene } from '../data/resolveScene'
import { SCENE_FORMAT, type Element, type SceneDocumentV2 } from '../data/sceneV2'
import { buildModel, elementIndexOf } from './SceneBuilder'

const translate = (x: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]

function doc(elements: Element[], extra: Partial<SceneDocumentV2> = {}): SceneDocumentV2 {
  return {
    format: SCENE_FORMAT,
    version: 2,
    project: { id: 'p', name: 'P', exportedAt: '2026-10-31T00:00:00Z' },
    coordinateSystem: { units: 'feet', upAxis: 'z' },
    geometries: [
      { id: 'door', kind: 'box', size: [3, 0.2, 7] },
      { id: 'wall', kind: 'box', size: [10, 0.5, 10] },
      { id: 'asset', kind: 'gltf', uri: 'https://example.test/chair.glb' },
    ],
    materials: [
      { id: 'wood', name: 'Wood', color: '#7a5230' },
      { id: 'glass', name: 'Glass', color: '#9ec9d6', opacity: 0.3 },
    ],
    elements,
    ...extra,
  }
}

const loadGltf = async () => {
  const group = new THREE.Group()
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  return group
}

describe('buildModel', () => {
  it('instances shared (geometry, material) pairs and keeps unique ones as meshes', async () => {
    const elements: Element[] = [0, 1, 2].map((i) => ({
      id: `door-${i}`,
      name: 'Door',
      categoryId: 'OST_Doors',
      matrix: translate(i * 5),
      parts: [
        { geometryId: 'door', materialId: 'wood' },
        { geometryId: 'door', materialId: 'glass' },
      ],
    }))
    elements.push({ id: 'wall', name: 'Wall', categoryId: 'OST_Walls', parts: [{ geometryId: 'wall', materialId: 'wood' }] })

    const { scene } = await resolveScene(doc(elements))
    const model = await buildModel(scene, { loadGltf })

    const instanced = model.pickables.filter((o) => (o as THREE.InstancedMesh).isInstancedMesh)
    expect(instanced).toHaveLength(2)
    expect(instanced.map((o) => (o as THREE.InstancedMesh).count)).toEqual([3, 3])
    expect(model.drawCalls).toBe(3)

    const glass = instanced.find(
      (o) => ((o as THREE.Mesh).material as THREE.Material).transparent,
    ) as THREE.InstancedMesh
    expect(glass.castShadow).toBe(false)
    const hit: THREE.Intersection = { object: glass, instanceId: 2, distance: 1, point: new THREE.Vector3() }
    expect(elementIndexOf(hit)).toBe(2)

    expect(model.partsOf(1)).toHaveLength(2)
    model.dispose()
  })

  it('applies the coordinate-system conversion on the root only', async () => {
    const { scene } = await resolveScene(
      doc([{ id: 'w', name: 'W', categoryId: 'c', parts: [{ geometryId: 'wall', materialId: 'wood' }] }]),
    )
    const model = await buildModel(scene, { loadGltf })
    const up = new THREE.Vector3(0, 0, 1).applyMatrix4(model.root.matrix)
    expect(up.y).toBeCloseTo(0.3048)
    expect(model.pickables[0]!.matrix.equals(new THREE.Matrix4())).toBe(true)
  })

  it('clones glTF assets per element and reports load failures as warnings', async () => {
    const elements: Element[] = ['a', 'b'].map((id) => ({
      id,
      name: id,
      categoryId: 'OST_Furniture',
      parts: [{ geometryId: 'asset', materialId: 'wood' }],
    }))
    const { scene } = await resolveScene(doc(elements))

    const ok = await buildModel(scene, { loadGltf })
    expect(ok.pickables).toHaveLength(2)
    expect(ok.partsOf(1)).toHaveLength(1)

    const failed = await buildModel(scene, {
      loadGltf: async () => {
        throw new Error('404')
      },
    })
    expect(failed.pickables).toHaveLength(0)
    expect(failed.warnings[0]).toMatch(/2 parts not drawn/)
  })
})
