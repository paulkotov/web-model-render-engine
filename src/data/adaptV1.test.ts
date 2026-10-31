import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import { adaptV1, isSceneDocumentV1 } from './adaptV1'
import { resolveScene } from './resolveScene'
import type { SceneDocumentV1, SceneNodeV1 } from './sceneV1'

const node = (id: string, overrides: Partial<SceneNodeV1> = {}): SceneNodeV1 => ({
  id,
  name: id,
  categoryId: 'OST_Walls',
  categoryName: 'Walls',
  categoryNameRu: 'Стены',
  levelId: 'L1',
  levelName: 'Level 1',
  familyId: 'f',
  familyName: 'Basic Wall',
  familyTypeId: 'ft',
  familyTypeName: 'Generic',
  transform: { position: [0, 0, 0], rotationEulerDeg: [0, 0, 0], scale: [1, 1, 1] },
  geometry: { kind: 'box', size: [4, 3, 0.2] },
  material: { color: '#c4b8a8' },
  propertyRef: id,
  ...overrides,
})

const v1 = (nodes: SceneNodeV1[]): SceneDocumentV1 => ({
  version: 1,
  project: { id: 'p', name: 'P', sourceRevit: 'P.rvt', exportedAt: '2026-01-01T00:00:00Z' },
  units: 'meters',
  upAxis: 'y',
  nodes,
  properties: {},
})

describe('adaptV1', () => {
  it('detects v1 documents', () => {
    expect(isSceneDocumentV1(v1([]))).toBe(true)
    expect(isSceneDocumentV1({ version: 2, elements: [] })).toBe(false)
  })

  it('shares identical boxes and materials across nodes', () => {
    const doc = adaptV1(v1([node('a'), node('b'), node('c', { material: { color: '#000000' } })]))
    expect(doc.geometries).toHaveLength(1)
    expect(doc.materials).toHaveLength(2)
    expect(doc.elements.map((e) => e.parts[0]!.geometryId)).toEqual(
      Array(3).fill(doc.geometries[0]!.id),
    )
  })

  it('converts position and Euler rotation into a column-major matrix', () => {
    const doc = adaptV1(
      v1([
        node('a', {
          transform: { position: [1, 2, 3], rotationEulerDeg: [0, 90, 0], scale: [1, 1, 1] },
        }),
      ]),
    )
    const m = new Matrix4().fromArray(doc.elements[0]!.matrix!)
    const p = new Vector3(1, 0, 0).applyMatrix4(m)
    expect(p.x).toBeCloseTo(1)
    expect(p.y).toBeCloseTo(2)
    expect(p.z).toBeCloseTo(2)
  })

  it('produces a document that passes v2 validation', async () => {
    const { warnings, skippedElements } = await resolveScene(adaptV1(v1([node('a'), node('b')])))
    expect(warnings).toEqual([])
    expect(skippedElements).toBe(0)
  })
})
